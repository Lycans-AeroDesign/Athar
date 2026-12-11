from django.conf import settings
from rest_framework import serializers

from .models import BackupJob, RestoreJob


class BackupJobSerializer(serializers.ModelSerializer):
    requested_by = serializers.SlugRelatedField(slug_field="email", read_only=True)
    can_download = serializers.SerializerMethodField()

    class Meta:
        model = BackupJob
        fields = [
            "id",
            "status",
            "requested_by",
            "error",
            "created_at",
            "completed_at",
            "can_download",
        ]

    def get_can_download(self, obj: BackupJob) -> bool:
        return obj.status == BackupJob.Status.DONE and bool(obj.archive)


class RestoreJobSerializer(serializers.ModelSerializer):
    requested_by = serializers.SlugRelatedField(slug_field="email", read_only=True)
    source_backup_id = serializers.PrimaryKeyRelatedField(source="source_backup", read_only=True)

    class Meta:
        model = RestoreJob
        fields = [
            "id",
            "source_backup_id",
            "uploaded_filename",
            "status",
            "requested_by",
            "summary",
            "error",
            "created_at",
            "completed_at",
        ]


class CreateRestoreJobSerializer(serializers.Serializer):
    backup_job_id = serializers.UUIDField()


class DownloadBackupSerializer(serializers.Serializer):
    passphrase = serializers.CharField(
        min_length=settings.BACKUP_PASSPHRASE_MIN_LENGTH, max_length=1024, trim_whitespace=False, write_only=True
    )


class BackupDownloadLinkSerializer(serializers.Serializer):
    url = serializers.CharField(help_text="Path to fetch the backup from (views.BackupDownloadByLinkView).")
    expires_in = serializers.IntegerField(help_text="Seconds the link stays usable.")


class UploadRestoreJobSerializer(serializers.Serializer):
    archive = serializers.FileField()
    # Every downloaded backup is passphrase-encrypted; the view reports a
    # missing or wrong passphrase as one error.
    passphrase = serializers.CharField(
        required=False, allow_blank=True, max_length=1024, trim_whitespace=False, write_only=True
    )
