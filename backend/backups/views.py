import logging
import tempfile
import zipfile
from pathlib import Path

import zstandard
from django.conf import settings
from django.core.files import File
from django.db import transaction
from django.http import Http404, StreamingHttpResponse
from django.shortcuts import get_object_or_404
from django.urls import reverse
from django.utils.decorators import method_decorator
from django.utils.http import content_disposition_header
from django.views.decorators.debug import sensitive_post_parameters
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from accounts.models import User
from audit.services import client_ip, log_action
from config.openapi import BAD_REQUEST, COMMON_ERRORS, NOT_FOUND
from config.pagination import paginated_response
from core import crypto
from core.shortcuts import org_object_or_404
from organization.models import Organization
from rbac.permissions import require_permission

from . import restore, services, tasks
from .models import BackupJob, RestoreJob
from .serializers import (
    BackupDownloadLinkSerializer,
    BackupJobSerializer,
    CreateRestoreJobSerializer,
    DownloadBackupSerializer,
    RestoreJobSerializer,
    UploadRestoreJobSerializer,
)

logger = logging.getLogger(__name__)

# organization.manage - the same permission knowledge/visibility.py's
# ADMIN_BYPASS_PERMISSION uses as the "is this an org admin" signal - is
# reused here rather than a new codename, since "who can back up this org's
# data" is exactly the same question as "who administers this org".
BACKUP_PERMISSION = "organization.manage"


class BackupJobListCreateView(APIView):
    permission_classes = [require_permission(BACKUP_PERMISSION)]

    @extend_schema(
        tags=["Backups"],
        summary="List the organization's backup jobs, most recent first",
        responses={200: BackupJobSerializer(many=True), **COMMON_ERRORS},
    )
    def get(self, request):
        queryset = BackupJob.objects.filter(organization=request.user.organization)
        return paginated_response(request, queryset, BackupJobSerializer)

    @extend_schema(
        tags=["Backups"],
        summary="Start a new backup of the organization's data and files (runs in the background)",
        responses={201: BackupJobSerializer, **COMMON_ERRORS},
    )
    def post(self, request):
        with transaction.atomic():
            services.lock_and_ensure_idle(request.user.organization, starting="backup")
            job = BackupJob.objects.create(organization=request.user.organization, requested_by=request.user)
        # Queued only once the job row is committed, so the worker can see it.
        tasks.generate_org_backup.delay(str(job.id))
        return Response(BackupJobSerializer(job).data, status=status.HTTP_201_CREATED)


class BackupJobDetailView(APIView):
    permission_classes = [require_permission(BACKUP_PERMISSION)]

    @extend_schema(
        tags=["Backups"],
        summary="Get a backup job's status",
        responses={200: BackupJobSerializer, 404: NOT_FOUND, **COMMON_ERRORS},
    )
    def get(self, request, pk):
        job = org_object_or_404(request, BackupJob, pk)
        return Response(BackupJobSerializer(job).data)

    @extend_schema(
        tags=["Backups"],
        summary="Delete a backup from the server",
        responses={204: None, 400: BAD_REQUEST, 404: NOT_FOUND, **COMMON_ERRORS},
    )
    def delete(self, request, pk):
        job = org_object_or_404(request, BackupJob, pk)
        # An interrupted (stale) job is still marked RUNNING - it must stay
        # deletable, or there's no way to clear it.
        if job.status == BackupJob.Status.RUNNING and not services.is_stale(job):
            raise ValidationError("Cannot delete a backup that is currently running.")
        if job.archive:
            job.archive.delete(save=False)
        job.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


@method_decorator(sensitive_post_parameters("passphrase"), name="dispatch")
class BackupDownloadLinkCreateView(APIView):
    """Step 1 of a download: checks the passphrase and returns a short-lived
    link (BackupDownloadByLinkView) that fetches the backup encrypted with it.
    POST, so the passphrase travels in the body and never in a URL. Throttled
    on its own scope: a download is a full export of the organization, so a
    stolen admin token shouldn't be able to pull it repeatedly."""

    permission_classes = [require_permission(BACKUP_PERMISSION)]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "backup_download"

    @extend_schema(
        tags=["Backups"],
        summary="Create a short-lived link to download a finished backup, encrypted with the given passphrase",
        request=DownloadBackupSerializer,
        responses={
            201: BackupDownloadLinkSerializer,
            400: OpenApiResponse(description="Not ready yet, or passphrase too short."),
            404: NOT_FOUND,
            **COMMON_ERRORS,
        },
    )
    def post(self, request, pk):
        job = org_object_or_404(request, BackupJob, pk)
        if job.status != BackupJob.Status.DONE or not job.archive:
            raise ValidationError("This backup isn't ready yet.")
        serializer = DownloadBackupSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        token = services.create_download_link(
            job, serializer.validated_data["passphrase"], user=request.user, client_ip=client_ip(request)
        )
        log_action(request.user, "backup.download_link.create", target=job, request=request)
        data = {
            "url": reverse("backups-download-by-link", args=[token]),
            "expires_in": settings.BACKUP_DOWNLOAD_LINK_TTL_SECONDS,
        }
        return Response(BackupDownloadLinkSerializer(data).data, status=status.HTTP_201_CREATED)


class BackupDownloadByLinkView(APIView):
    """Step 2: streams the backup, encrypted with the passphrase the link was
    created with. No login - the token decides (see services.consume_download_link
    for everything it checks) - so the browser's own download manager, or a
    download-manager extension that takes the download over, can fetch it.

    Every fetch of the same link returns byte-identical output (the stream
    header and key are fixed when the link is created), so a download that's
    taken over and fetched again still produces the same file."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "backup_download_link"

    @extend_schema(
        tags=["Backups"],
        summary="Download a backup through a link from the download-link endpoint",
        responses={200: OpenApiResponse(description="The encrypted .athar archive."), 404: NOT_FOUND},
    )
    def get(self, request, token):
        link = services.consume_download_link(token, client_ip=client_ip(request))
        if link is None:
            raise Http404
        job, archive = link.backup, link.backup.archive
        if not archive:  # consume_download_link already checked; narrows the type
            raise Http404
        stream = (bytes(link.stream_header), crypto.open_sealed_key(bytes(link.sealed_key)))

        def content():
            with archive.open("rb") as stored:
                yield from crypto.iter_encrypt(crypto.iter_decrypt(stored), stream=stream)

        log_action(
            link.created_by,
            "backup.download",
            target=job,
            metadata={"download_link": str(link.id), "fetch": link.uses},
            request=request,
        )
        response = StreamingHttpResponse(content(), content_type="application/octet-stream")
        # Re-encrypting with the same chunking yields exactly the stored file's size. Declaring
        # it lets the browser show progress, and some proxies reset a long response without it.
        response["Content-Length"] = str(archive.size)
        response["Content-Disposition"] = content_disposition_header(True, f"backup-{job.created_at:%Y-%m-%d}.athar")
        response["Cache-Control"] = "no-store"
        response["Referrer-Policy"] = "no-referrer"
        response["X-Robots-Tag"] = "noindex"
        # Byte ranges aren't served (each fetch streams the whole file), so download
        # managers fall back to one connection instead of splitting the download.
        response["Accept-Ranges"] = "none"
        return response


class RestoreJobListCreateView(APIView):
    """Restores the organization from one of its own BackupJobs - see
    backups/restore.py for exactly what "restore" means here (a full
    wipe-and-replace at the org scope). Only a backup belonging to the same
    organization can be used as a source (enforced below), so this can never
    pull another organization's data in via a guessed BackupJob id."""

    permission_classes = [require_permission(BACKUP_PERMISSION)]

    @extend_schema(
        tags=["Backups"],
        summary="List the organization's restore jobs, most recent first",
        responses={200: RestoreJobSerializer(many=True), **COMMON_ERRORS},
    )
    def get(self, request):
        queryset = RestoreJob.objects.filter(organization=request.user.organization)
        return paginated_response(request, queryset, RestoreJobSerializer)

    @extend_schema(
        tags=["Backups"],
        summary="Restore the organization's content from one of its own backups (runs in the background)",
        request=CreateRestoreJobSerializer,
        responses={201: RestoreJobSerializer, 400: BAD_REQUEST, 404: NOT_FOUND, **COMMON_ERRORS},
    )
    def post(self, request):
        serializer = CreateRestoreJobSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        backup_job = get_object_or_404(
            BackupJob,
            pk=serializer.validated_data["backup_job_id"],
            organization=request.user.organization,
            status=BackupJob.Status.DONE,
        )
        with transaction.atomic():
            services.lock_and_ensure_idle(request.user.organization, starting="restore")
            job = RestoreJob.objects.create(
                organization=request.user.organization, source_backup=backup_job, requested_by=request.user
            )
            log_action(
                request.user,
                "backup.restore",
                target=job,
                metadata={"source_backup": str(backup_job.id)},
                request=request,
            )
        tasks.restore_org_backup.delay(str(job.id))
        return Response(RestoreJobSerializer(job).data, status=status.HTTP_201_CREATED)


def _validate_archive_contents(archive_file, organization) -> None:
    """Cheap up-front checks on the (decrypted) archive so an obviously wrong
    upload fails here, with a clear message, instead of minutes later in the
    background task. Supports both Zstandard-compressed and legacy zip archives.
    The archive is still treated as untrusted by restore.py itself - this isn't
    what keeps a crafted archive in bounds, that is."""
    max_bytes = settings.BACKUP_UPLOAD_MAX_SIZE_MB * 1024 * 1024
    archive_file.seek(0)
    magic = archive_file.read(4)
    archive_file.seek(0)
    if magic == services.ZSTD_MAGIC:
        with tempfile.TemporaryFile() as decompressed:
            try:
                services.decompress_zstd_bounded(archive_file, decompressed, max_bytes=max_bytes * 10)
            except services.ArchiveTooLarge as exc:
                # A fixed message rather than str(exc) - same wording, but no
                # exception text reaches the response (CodeQL stack-trace-exposure).
                raise ValidationError({"archive": ["This archive expands to an unreasonable size."]}) from exc
            except zstandard.ZstdError as exc:
                logger.info("Backup archive failed to decompress: %s", exc)
                raise ValidationError({"archive": ["This isn't an Athar backup file."]}) from exc
            archive_file.seek(0)
            decompressed.seek(0)
            _validate_zip_archive(decompressed, organization, max_bytes)
    else:
        _validate_zip_archive(archive_file, organization, max_bytes)
        archive_file.seek(0)


def _validate_zip_archive(zip_file, organization, max_bytes: int) -> None:
    if not zipfile.is_zipfile(zip_file):
        raise ValidationError({"archive": ["This isn't an Athar backup file."]})
    zip_file.seek(0)
    with zipfile.ZipFile(zip_file) as zf:
        names = set(zf.namelist())
        # Zip-bomb guard: a real backup barely compresses (most of its bulk
        # is already-compressed uploads), so 10x the upload cap is generous.
        if sum(info.file_size for info in zf.infolist()) > max_bytes * 10:
            raise ValidationError({"archive": ["This archive expands to an unreasonable size."]})
        if not names & {"manifest.json", "users.csv", "articles.csv"}:
            raise ValidationError({"archive": ["This doesn't look like an Athar backup."]})
        try:
            manifest = restore.read_manifest(zf)
        except restore.RestoreError as exc:
            # The only RestoreError read_manifest can raise carries this exact
            # wording (see restore.py) - restated here rather than flowing the
            # exception's message into the response (CodeQL
            # stack-trace-exposure); the real exception stays in the log via
            # the chained cause.
            logger.info("Backup archive sanity check failed: %s", exc)
            raise ValidationError({"archive": ["This backup's manifest.json is not valid JSON."]}) from exc
    zip_file.seek(0)
    # A backup of a *different* organization that still exists on this
    # server can't be restored here: its rows' ids are still in use by that
    # organization. (One whose organization is gone - the disaster-recovery
    # case of a fresh server - is fine.)
    source_id = manifest.get("organization_id")
    if source_id and source_id != str(organization.id):
        source = Organization.objects.filter(id=source_id).first()
        if source is not None:
            if not User.objects.filter(organization=source).exists():
                # The usual fresh-server mistake: every install seeds an empty
                # default organization (organization/migrations/0002), and a
                # backup of the old server's default organization carries that
                # same fixed id. Signing up through "Create a Team" makes a
                # second organization, which can't take this archive.
                raise ValidationError(
                    {
                        "archive": [
                            f'This backup is of the organization "{source.name}", which already exists on this '
                            "server with no members. Restore it from an admin account in that organization: the "
                            "server operator can create one with `python manage.py bootstrap_admin --email "
                            f"<your email> --organization {source.slug}`."
                        ]
                    }
                )
            raise ValidationError({"archive": ["This backup belongs to another organization on this server."]})


@method_decorator(sensitive_post_parameters("passphrase"), name="dispatch")
class RestoreJobUploadView(APIView):
    """Restores the organization from an uploaded backup archive - for when
    the server-side copy is gone (e.g. a fresh server after losing the old
    one). Same restore as RestoreJobListCreateView; the archive is kept only
    until the restore finishes (see tasks.restore_org_backup)."""

    permission_classes = [require_permission(BACKUP_PERMISSION)]
    parser_classes = [MultiPartParser, FormParser]

    @extend_schema(
        tags=["Backups"],
        summary="Restore the organization from an uploaded backup file (runs in the background)",
        request={"multipart/form-data": UploadRestoreJobSerializer},
        responses={201: RestoreJobSerializer, 400: BAD_REQUEST, **COMMON_ERRORS},
    )
    def post(self, request):
        serializer = UploadRestoreJobSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        uploaded_file = serializer.validated_data["archive"]
        passphrase = serializer.validated_data.get("passphrase") or None
        if uploaded_file.size > settings.BACKUP_UPLOAD_MAX_SIZE_MB * 1024 * 1024:
            raise ValidationError(
                {"archive": [f"This file is too large - the limit is {settings.BACKUP_UPLOAD_MAX_SIZE_MB}MB."]}
            )
        # Fail fast before the (slow) decrypt/validate below; checked again
        # under the lock when the job is actually saved.
        with transaction.atomic():
            services.lock_and_ensure_idle(request.user.organization, starting="restore")
        job = RestoreJob(
            organization=request.user.organization,
            requested_by=request.user,
            uploaded_filename=uploaded_file.name[:255],
        )
        # Decrypted here, in the request, rather than in the Celery task, so
        # the passphrase never has to pass through the broker - and so a
        # wrong passphrase is reported straight away. What's stored until the
        # task runs is re-encrypted with the server key.
        if not crypto.is_encrypted(uploaded_file):
            raise ValidationError({"archive": ["This isn't an encrypted Athar backup (.athar) file."]})
        with tempfile.TemporaryDirectory() as tmp_dir:
            plaintext_path = Path(tmp_dir) / "archive.zip"
            try:
                crypto.verify_passphrase(uploaded_file, passphrase)
                with open(plaintext_path, "wb") as plaintext:
                    crypto.decrypt_file(uploaded_file, plaintext, passphrase)
            except crypto.DecryptionError as exc:
                # crypto deliberately raises one error for "wrong
                # passphrase" and "corrupted/tampered-with archive" (AES-GCM
                # can't tell them apart either) - so one static client
                # message covers every variant; the specific reason stays
                # server-side via the chained exception (CodeQL
                # stack-trace-exposure).
                logger.info("Backup upload decryption failed: %s", exc)
                raise ValidationError(
                    {
                        "passphrase": [
                            "This archive couldn't be decrypted - the passphrase may be wrong, or the backup was made by an incompatible version."
                        ]
                    }
                ) from exc
            encrypted_path = Path(tmp_dir) / "archive.zip.enc"
            with open(plaintext_path, "rb") as archive_file:
                _validate_archive_contents(archive_file, request.user.organization)
                with open(encrypted_path, "wb") as encrypted:
                    crypto.encrypt_file(archive_file, encrypted)
            with open(encrypted_path, "rb") as encrypted:
                job.uploaded_archive.save(f"{job.id}.zip.enc", File(encrypted), save=False)
        try:
            with transaction.atomic():
                services.lock_and_ensure_idle(request.user.organization, starting="restore")
                job.save()
                log_action(
                    request.user,
                    "backup.restore",
                    target=job,
                    metadata={"uploaded_filename": job.uploaded_filename},
                    request=request,
                )
        except ValidationError:
            if job.uploaded_archive:
                job.uploaded_archive.delete(save=False)
            raise
        tasks.restore_org_backup.delay(str(job.id))
        return Response(RestoreJobSerializer(job).data, status=status.HTTP_201_CREATED)


class RestoreJobDetailView(APIView):
    permission_classes = [require_permission(BACKUP_PERMISSION)]

    @extend_schema(
        tags=["Backups"],
        summary="Get a restore job's status and summary",
        responses={200: RestoreJobSerializer, 404: NOT_FOUND, **COMMON_ERRORS},
    )
    def get(self, request, pk):
        job = org_object_or_404(request, RestoreJob, pk)
        return Response(RestoreJobSerializer(job).data)
