import uuid

from django.conf import settings
from django.contrib.postgres.indexes import GinIndex
from django.contrib.postgres.search import SearchVector, SearchVectorField
from django.db import models
from django.db.models.signals import post_delete
from django.dispatch import receiver

# Same text-search config as every other searchable model (knowledge/search.py has no
# model imports, so importing it here can't create a cycle).
from knowledge.search import SEARCH_CONFIG


def stored_file_upload_path(instance, filename):
    return f"uploads/{instance.id}/{filename}"


class StoredFile(models.Model):
    class TextStatus(models.TextChoices):
        # Lifecycle of extracted_text - see files/text_extraction.py and
        # services.extract_stored_file_text.
        PENDING = "PENDING", "Pending"  # queued, not extracted yet
        DONE = "DONE", "Done"  # text found and stored
        EMPTY = "EMPTY", "No text"  # parsed fine but no text layer (e.g. a scanned PDF)
        FAILED = "FAILED", "Failed"  # unreadable, malformed, or hit a resource limit
        SKIPPED = "SKIPPED", "Skipped"  # not a type we extract, encrypted, or too large

    id = models.UUIDField(primary_key=True, default=uuid.uuid7, editable=False)
    organization = models.ForeignKey("organization.Organization", on_delete=models.CASCADE, related_name="+")
    file = models.FileField(upload_to=stored_file_upload_path)
    original_filename = models.CharField(max_length=255)
    content_type = models.CharField(max_length=100, blank=True)
    size = models.PositiveBigIntegerField(default=0)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="uploaded_files",
    )
    # Codename (e.g. "file.read") a caller must hold to download this file.
    # Swappable for a real object-level visibility model later without migrating this away.
    required_permission = models.CharField(max_length=100, default="file.read")
    created_at = models.DateTimeField(auto_now_add=True)
    # Null until something durable references this file (an owning FK, an attachment row,
    # or a markdown body's embedded download link - see services.confirm_stored_files and
    # confirm_stored_files_in_text). Uploads are staged first (the upload-then-save pattern
    # every editor uses), so a discarded upload would otherwise leak; the periodic
    # `delete_unconfirmed_files` task (files/tasks.py) reclaims rows still null past a grace
    # period. A staging flag, not a moderation/visibility concept.
    confirmed_at = models.DateTimeField(null=True, blank=True, db_index=True)
    # Text read out of the file (PDFs only for now) so a record is found by what its
    # attachments say - see knowledge/search.py's file-text matching. Derived data: never
    # exported in backups, re-extracted on restore. Untrusted text from the file - never
    # render it as HTML/markdown.
    extracted_text = models.TextField(blank=True, default="")
    text_status = models.CharField(max_length=10, choices=TextStatus.choices, default=TextStatus.PENDING)
    text_extracted_at = models.DateTimeField(null=True, blank=True)
    # Full-text only, no trigram column: fuzzy matching over whole documents is slow and
    # noisy, and exact-word matching is what a datasheet search needs.
    text_vector = models.GeneratedField(
        expression=SearchVector("extracted_text", config=SEARCH_CONFIG),
        output_field=SearchVectorField(),
        db_persist=True,
    )

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            GinIndex(fields=["text_vector"], name="files_text_vector"),
            # files.tasks.delete_unconfirmed_files: unconfirmed rows past the grace period.
            models.Index(
                fields=["created_at"], condition=models.Q(confirmed_at__isnull=True), name="files_unconfirmed_created"
            ),
        ]

    def __str__(self):
        return self.original_filename


@receiver(post_delete, sender=StoredFile)
def _delete_thumbnails(sender, instance, **kwargs):
    # Every path that deletes a StoredFile (files.services.delete_file, the
    # unconfirmed-file sweep, account deletion, ...) goes through here, so
    # none of them can leave its generated thumbnails behind. If the delete is
    # later rolled back, the thumbnails are just regenerated on next request.
    from .thumbnails import delete_thumbnails

    delete_thumbnails(instance)
