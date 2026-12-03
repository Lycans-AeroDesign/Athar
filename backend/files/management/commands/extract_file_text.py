from django.core.management.base import BaseCommand

from files import text_extraction
from files.models import StoredFile
from files.services import extract_pending_files


class Command(BaseCommand):
    help = (
        "Show or manage PDF text extraction. Not needed for normal operation: the "
        "extract-pending-file-text background job works through PENDING files on its own, "
        "including files uploaded before text extraction existed."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--all",
            action="store_true",
            help="Mark every PDF PENDING again so it's re-extracted (e.g. after raising FILE_TEXT_MAX_PAGES).",
        )
        parser.add_argument(
            "--now",
            action="store_true",
            help="Extract every PENDING file here, one at a time, instead of waiting for the background job.",
        )

    def handle(self, *args, **options):
        if options["all"]:
            count = StoredFile.objects.filter(text_extraction.extractable_files_q()).update(
                text_status=StoredFile.TextStatus.PENDING
            )
            self.stdout.write(f"Marked {count} PDF(s) for re-extraction.")

        if options["now"]:
            total = 0
            while processed := extract_pending_files():
                total += processed
                self.stdout.write(f"Extracted {total} so far...")
            self.stdout.write(self.style.SUCCESS(f"Extracted {total} file(s)."))

        pending = StoredFile.objects.filter(text_status=StoredFile.TextStatus.PENDING).count()
        self.stdout.write(f"{pending} file(s) waiting for the background job.")
