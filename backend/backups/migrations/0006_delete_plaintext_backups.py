"""Deletes backups stored before at-rest encryption existed (plain .zip
archives) - nothing reads unencrypted archives any more (see
services.open_decrypted_archive). Backups that are still encrypted, and
backups whose file is already gone, are left alone."""

import logging

from django.db import migrations

from core import crypto

logger = logging.getLogger(__name__)


def delete_plaintext_backups(apps, schema_editor):
    BackupJob = apps.get_model("backups", "BackupJob")
    for job in BackupJob.objects.exclude(archive="").exclude(archive__isnull=True).iterator():
        try:
            with job.archive.open("rb") as stored:
                encrypted = crypto.is_encrypted(stored)
        except Exception:  # noqa: BLE001 - a missing or unreadable file must not block the deploy
            logger.warning("Skipping backup %s: its archive couldn't be opened", job.pk, exc_info=True)
            continue
        if encrypted:
            continue
        logger.warning("Deleting unencrypted backup %s (%s)", job.pk, job.archive.name)
        job.archive.delete(save=False)
        job.delete()


class Migration(migrations.Migration):
    dependencies = [
        ("backups", "0005_backupdownloadlink"),
    ]

    operations = [
        migrations.RunPython(delete_plaintext_backups, migrations.RunPython.noop),
    ]
