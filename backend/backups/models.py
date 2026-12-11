from django.conf import settings
from django.db import models

from core.models import OrganizationScopedModel, TimeStampedModel, UUIDPrimaryKeyModel


def backup_archive_upload_path(instance: "BackupJob", filename: str) -> str:
    return f"backups/{instance.organization_id}/{instance.id}.zip.enc"


class BackupJob(UUIDPrimaryKeyModel, OrganizationScopedModel, TimeStampedModel):
    """One export of an organization's own data (see backups/services.py's
    build_org_backup_archive) - run as a Celery task (backups/tasks.py) so
    downloading a large org's backup never ties up a request. Gated on
    organization.manage throughout (views.py) - the same permission that
    already uniquely identifies an org admin elsewhere in this app (see
    knowledge/visibility.py's ADMIN_BYPASS_PERMISSION)."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        RUNNING = "RUNNING", "Running"
        DONE = "DONE", "Done"
        FAILED = "FAILED", "Failed"

    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    # Uses STORAGES["default"] (local disk or S3-compatible), like files.StoredFile.file.
    # Encrypted with the server key (core/crypto.py); older archives are plaintext .zip and
    # everything that reads one handles both.
    archive = models.FileField(upload_to=backup_archive_upload_path, null=True, blank=True)
    error = models.TextField(blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.organization_id} backup ({self.status}) @ {self.created_at:%Y-%m-%d %H:%M}"


def uploaded_restore_archive_path(instance: "RestoreJob", filename: str) -> str:
    return f"backups/{instance.organization_id}/restores/{instance.id}.zip.enc"


class RestoreJob(UUIDPrimaryKeyModel, OrganizationScopedModel, TimeStampedModel):
    """Restores an organization from one of its own BackupJob archives, or
    from an archive an admin uploaded (e.g. onto a fresh server after losing
    the old one) - see backups/restore.py for the actual wipe-and-replace
    logic and exactly what is/isn't restored. Same Celery-task shape as
    BackupJob (backups/tasks.py), same organization.manage gate (views.py)."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        RUNNING = "RUNNING", "Running"
        DONE = "DONE", "Done"
        FAILED = "FAILED", "Failed"

    # SET_NULL, not CASCADE - deleting the source backup later shouldn't
    # delete the historical record that a restore from it happened.
    source_backup = models.ForeignKey(BackupJob, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    # Set instead of source_backup for an uploaded archive. Deleted as soon
    # as the restore finishes (see tasks.restore_org_backup) - it holds
    # password hashes, so it shouldn't outlive its one use.
    uploaded_archive = models.FileField(upload_to=uploaded_restore_archive_path, null=True, blank=True)
    uploaded_filename = models.CharField(max_length=255, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    # {"created": {"articles": 12, ...}, "orphaned_user_refs": 2, "missing_files": 0} -
    # see restore.RestoreSummary.as_dict().
    summary = models.JSONField(default=dict, blank=True)
    error = models.TextField(blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.organization_id} restore ({self.status}) @ {self.created_at:%Y-%m-%d %H:%M}"


class BackupDownloadLink(UUIDPrimaryKeyModel, TimeStampedModel):
    """A short-lived link that downloads one backup, encrypted with the
    passphrase the admin chose when creating it - so the browser (or a
    download manager) can fetch it with a plain GET, without the Bearer
    token or the passphrase. See services.create_download_link.

    Not an OrganizationScopedModel: it's only ever valid for its backup, which
    already carries the organization. Only a SHA-256 hash of the token is
    stored. The stream key is sealed with the server key (core.crypto.seal_key),
    and stream_header holds the salt and nonce prefix, so every fetch of the
    link returns byte-identical output. Expired links are deleted hourly
    (tasks.delete_expired_download_links)."""

    backup = models.ForeignKey(BackupJob, on_delete=models.CASCADE, related_name="download_links")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    token_hash = models.CharField(max_length=64, unique=True)
    # The address the link was created from; it only works from there.
    client_ip = models.GenericIPAddressField(null=True, blank=True)
    stream_header = models.BinaryField()
    sealed_key = models.BinaryField()
    expires_at = models.DateTimeField()
    uses = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"download link for {self.backup_id} (expires {self.expires_at:%Y-%m-%d %H:%M})"
