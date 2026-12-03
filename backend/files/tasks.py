from celery import shared_task

from . import services


@shared_task
def delete_unconfirmed_files() -> int:
    """Runs services.delete_unconfirmed_files on a schedule - see
    config/settings.py's CELERY_BEAT_SCHEDULE and StoredFile.confirmed_at's
    docstring for the staging/confirm design this reclaims."""
    return services.delete_unconfirmed_files()


# No retries: a file that failed once - malformed or built to exhaust resources -
# would fail again; it stays FAILED and the next run moves on.
@shared_task(ignore_result=True)
def extract_pending_file_text() -> int:
    """Runs services.extract_pending_files on a schedule - see CELERY_BEAT_SCHEDULE.
    Uploads only mark files PENDING; this job does the work, a small batch at a time."""
    return services.extract_pending_files()
