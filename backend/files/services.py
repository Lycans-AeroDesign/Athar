import logging
import re
from datetime import timedelta

from django.conf import settings
from django.db import connection
from django.utils import timezone

from audit.services import log_action
from billing.services import check_storage_limit

from . import text_extraction
from .models import StoredFile

logger = logging.getLogger(__name__)

# A newly uploaded, never-attached file sits unconfirmed for this long before
# the periodic sweep (files/tasks.py:delete_unconfirmed_files) reclaims it -
# long enough that a user mid-edit on a long form isn't punished for taking a
# lunch break, short enough that abandoned uploads don't pile up for good.
UNCONFIRMED_FILE_GRACE_PERIOD = timedelta(hours=24)

# Matches the exact shape StoredFileSerializer.get_download_url emits - see
# files/serializers.py. Used to find files a markdown body embeds by URL
# (MarkdownEditor.tsx's inline image/file upload) rather than by a real FK,
# so confirm_stored_files_in_text can mark those confirmed too.
_DOWNLOAD_URL_RE = re.compile(
    r"/api/v1/files/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/download/"
)


def upload_file(*, uploaded_file, required_permission: str, actor, request=None) -> StoredFile:
    check_storage_limit(actor.organization, uploaded_file.size)
    content_type = uploaded_file.content_type or ""
    stored_file = StoredFile.objects.create(
        organization=actor.organization,
        file=uploaded_file,
        original_filename=uploaded_file.name,
        content_type=content_type,
        size=uploaded_file.size,
        uploaded_by=actor,
        required_permission=required_permission,
        text_status=initial_text_status(filename=uploaded_file.name, content_type=content_type),
    )
    log_action(actor=actor, action="file.upload", target=stored_file, request=request)
    # A PENDING file is picked up by the extract-pending-file-text background job
    # (extract_pending_files below) - not queued here, so a burst of uploads can't
    # start a burst of parsers.
    return stored_file


def initial_text_status(*, filename: str, content_type: str) -> str:
    """PENDING for a file text extraction handles, SKIPPED for anything else."""
    if text_extraction.is_extractable(filename=filename, content_type=content_type):
        return StoredFile.TextStatus.PENDING
    return StoredFile.TextStatus.SKIPPED


# Arbitrary constant naming the Postgres advisory lock extract_pending_files holds.
_EXTRACTION_LOCK_KEY = 7_204_311_001


def extract_pending_files(limit: int | None = None) -> int:
    """Extracts the text of up to `limit` (default FILE_TEXT_BATCH_SIZE) PENDING files,
    oldest first, one at a time. Returns how many were processed.

    Run by the extract-pending-file-text beat job, so text extraction costs at most
    one parser process on the whole instance at any moment, however many PDFs are
    uploaded at once - a burst just waits a few more minutes. The same job works
    through files uploaded before text extraction existed (they start PENDING).
    A Postgres advisory lock keeps runs from overlapping, across all workers.
    """
    limit = settings.FILE_TEXT_BATCH_SIZE if limit is None else limit
    with connection.cursor() as cursor:
        cursor.execute("SELECT pg_try_advisory_lock(%s)", [_EXTRACTION_LOCK_KEY])
        if not cursor.fetchone()[0]:
            return 0  # the previous run is still going
    try:
        skip_unextractable_pending_files()
        batch = list(
            StoredFile.objects.filter(text_status=StoredFile.TextStatus.PENDING)
            .only("id", "file", "original_filename", "content_type", "size")
            .order_by("created_at")[:limit]
        )
        for stored_file in batch:
            extract_stored_file_text(stored_file)
        return len(batch)
    finally:
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_unlock(%s)", [_EXTRACTION_LOCK_KEY])


def skip_unextractable_pending_files() -> int:
    """Settles PENDING files of types extraction doesn't handle (the migration starts
    every existing file as PENDING) so the job doesn't look at them again."""
    return (
        StoredFile.objects.filter(text_status=StoredFile.TextStatus.PENDING)
        .exclude(text_extraction.extractable_files_q())
        .update(text_status=StoredFile.TextStatus.SKIPPED)
    )


def extract_stored_file_text(stored_file: StoredFile) -> str:
    """Reads the file, extracts its text (in a sandboxed process - see
    text_extraction) and stores the result. Returns the new text_status."""
    limit = settings.FILE_TEXT_MAX_FILE_MB * 1024 * 1024
    if stored_file.size > limit:
        result = text_extraction.ExtractionResult(StoredFile.TextStatus.SKIPPED)
    else:
        try:
            with stored_file.file.open("rb") as handle:
                data = handle.read(limit + 1)
        except OSError:
            logger.warning("Text extraction: can't read file %s from storage", stored_file.pk)
            result = text_extraction.ExtractionResult(StoredFile.TextStatus.FAILED)
        else:
            result = text_extraction.extract_text(
                data, filename=stored_file.original_filename, content_type=stored_file.content_type
            )
    # update(), not save(): the row may have been edited or deleted while the
    # extraction ran, and this must neither overwrite other fields nor resurrect it.
    StoredFile.objects.filter(pk=stored_file.pk).update(
        extracted_text=result.text,
        text_status=result.status,
        text_extracted_at=timezone.now(),
    )
    return result.status


def delete_file(*, stored_file: StoredFile, actor, request=None) -> None:
    log_action(
        actor=actor,
        action="file.delete",
        metadata={"file_id": str(stored_file.pk), "filename": stored_file.original_filename},
        request=request,
    )
    stored_file.file.delete(save=False)
    stored_file.delete()


def confirm_stored_files(*values) -> None:
    """Marks each StoredFile among `values` as confirmed - i.e. actually
    referenced by something durable, not still a staged upload the cleanup
    sweep should reclaim. Ignores None and non-StoredFile values so callers
    can pass a create/update function's whole fields dict/kwargs through
    without filtering first (e.g. confirm_stored_files(*fields.values()) in a
    generic update_X(*, x, **fields) function). Idempotent."""
    now = timezone.now()
    for value in values:
        if isinstance(value, StoredFile) and value.confirmed_at is None:
            value.confirmed_at = now
            value.save(update_fields=["confirmed_at"])


def confirm_stored_files_in_text(*texts, organization) -> None:
    """Same idea as confirm_stored_files, but for files referenced by URL
    inside a markdown body (MarkdownEditor.tsx's inline upload inserts a
    `download_url` link/image reference, not a real FK) rather than a
    resolved StoredFile object. Scoped to `organization` so a stray id typed
    into text can never confirm (and thus save from the sweep) another org's
    file - matches every other cross-org guard in this app."""
    ids: set[str] = set()
    for text in texts:
        if text:
            ids.update(_DOWNLOAD_URL_RE.findall(text))
    if not ids:
        return
    StoredFile.objects.filter(pk__in=ids, organization=organization, confirmed_at__isnull=True).update(
        confirmed_at=timezone.now()
    )


def delete_unconfirmed_files() -> int:
    """Reclaims storage/DB rows from uploads that were never attached to
    anything - see StoredFile.confirmed_at's docstring. System-triggered (no
    actor), so this skips the log_action audit trail delete_file uses for a
    real user-initiated delete; these were never live in the first place."""
    cutoff = timezone.now() - UNCONFIRMED_FILE_GRACE_PERIOD
    stale = StoredFile.objects.filter(confirmed_at__isnull=True, created_at__lt=cutoff)
    count = 0
    for stored_file in stale:
        stored_file.file.delete(save=False)
        stored_file.delete()
        count += 1
    if count:
        logger.info("delete_unconfirmed_files: reclaimed %d unconfirmed file(s)", count)
    return count
