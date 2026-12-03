"""Text extraction from uploaded files, so search can match what a file says.

Only PDFs for now. New types plug into `extract_text` by content type.

Security model: an uploaded PDF is untrusted input. The parser (pypdf, pure Python)
runs in a separate process (pdf_text_worker.py) under OS limits - address space,
CPU seconds, no file writes, no child processes - plus a wall-clock timeout. A
decompression bomb, deeply nested objects or an infinite loop end that process, not
the Celery worker, and the file is simply marked FAILED. Nothing in the PDF is
executed, and the extracted text is treated as untrusted text by every consumer.
"""

import json
import logging
import re
import subprocess
import sys
import unicodedata
from dataclasses import dataclass
from pathlib import Path

from django.conf import settings
from django.db.models import Q

# OS resource limits are Unix only - the backend runs on Linux; on a Windows dev
# machine the parser gets the timeout alone.
HAS_RLIMITS = sys.platform != "win32"
if sys.platform != "win32":
    import resource

logger = logging.getLogger(__name__)

WORKER_SCRIPT = Path(__file__).with_name("pdf_text_worker.py")

PDF_CONTENT_TYPES = frozenset({"application/pdf", "application/x-pdf"})


@dataclass(frozen=True)
class ExtractionResult:
    status: str  # one of StoredFile.TextStatus' values
    text: str = ""


def is_pdf(*, filename: str, content_type: str) -> bool:
    return content_type.lower() in PDF_CONTENT_TYPES or filename.lower().endswith(".pdf")


def is_extractable(*, filename: str, content_type: str) -> bool:
    """Whether `extract_text` handles this kind of file at all."""
    return is_pdf(filename=filename, content_type=content_type)


def extractable_files_q() -> Q:
    """The database-side version of is_extractable, for StoredFile querysets."""
    return Q(content_type__in=PDF_CONTENT_TYPES) | Q(original_filename__iendswith=".pdf")


def extract_text(data: bytes, *, filename: str, content_type: str) -> ExtractionResult:
    if not is_extractable(filename=filename, content_type=content_type):
        return ExtractionResult("SKIPPED")
    if len(data) > settings.FILE_TEXT_MAX_FILE_MB * 1024 * 1024:
        return ExtractionResult("SKIPPED")
    return extract_pdf_text(data)


def extract_pdf_text(data: bytes) -> ExtractionResult:
    try:
        completed = subprocess.run(
            _worker_command(),
            input=data,
            capture_output=True,
            timeout=settings.FILE_TEXT_TIMEOUT_SECONDS,
            preexec_fn=_limit_resources if HAS_RLIMITS else None,
            # A bare environment: nothing from the server's env (secrets, DB URLs)
            # is visible to the process parsing untrusted input.
            env={"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8", "PYTHONIOENCODING": "utf-8"},
            check=False,
        )
    except subprocess.TimeoutExpired:
        logger.warning("PDF text extraction timed out after %ss", settings.FILE_TEXT_TIMEOUT_SECONDS)
        return ExtractionResult("FAILED")

    if completed.returncode != 0:
        # Killed by a limit (SIGKILL/SIGXCPU, MemoryError) or crashed on a malformed file.
        logger.warning(
            "PDF text extraction exited with %s: %s",
            completed.returncode,
            completed.stderr.decode("utf-8", "replace")[-500:],
        )
        return ExtractionResult("FAILED")

    try:
        payload = json.loads(completed.stdout)
        status, text = payload["status"], payload["text"]
    except (ValueError, KeyError, TypeError):
        logger.warning("PDF text extraction returned malformed output")
        return ExtractionResult("FAILED")

    if status == "encrypted":
        return ExtractionResult("SKIPPED")
    if status != "ok" or not isinstance(text, str):
        return ExtractionResult("FAILED")
    text = clean_text(text)
    return ExtractionResult("DONE", text) if text else ExtractionResult("EMPTY")


def _worker_command() -> list[str]:
    return [
        sys.executable,
        "-I",  # isolated: ignores PYTHON* env vars, user site-packages and the cwd
        "-B",  # no .pyc writes - the process may not write files at all (RLIMIT_FSIZE)
        str(WORKER_SCRIPT),
        str(settings.FILE_TEXT_MAX_PAGES),
        str(settings.FILE_TEXT_MAX_CHARS),
    ]


def _limit_resources() -> None:  # pragma: no cover - runs in the child process
    if sys.platform == "win32":
        return
    memory = settings.FILE_TEXT_MEMORY_MB * 1024 * 1024
    cpu = settings.FILE_TEXT_TIMEOUT_SECONDS
    resource.setrlimit(resource.RLIMIT_AS, (memory, memory))
    resource.setrlimit(resource.RLIMIT_CPU, (cpu, cpu + 5))
    resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))  # may not write any file
    resource.setrlimit(resource.RLIMIT_NPROC, (0, 0))  # may not start processes
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))  # no core dumps of file contents


# Control characters other than tab and newline. NUL in particular can't be stored in
# a Postgres text column at all.
_CONTROL_CHARS = re.compile(r"[\x00-\x08\x0b-\x1f\x7f-\x9f]")
_SPACES = re.compile(r"[ \t ]+")
_BLANK_LINES = re.compile(r"\n\s*\n+")


def clean_text(text: str) -> str:
    """Normalizes extracted text for storage and search.

    NFKC folds Arabic presentation forms (the shaped glyph code points many PDFs
    store, e.g. U+FEE0) back to the base letters people type, and ligatures such
    as "ﬁ" back to "fi" - without it, Arabic text and many English words in PDFs
    would never match a search.
    """
    text = text.encode("utf-8", "ignore").decode("utf-8")  # drops lone surrogates
    text = unicodedata.normalize("NFKC", text)
    text = _CONTROL_CHARS.sub(" ", text)
    text = _SPACES.sub(" ", text)
    text = _BLANK_LINES.sub("\n\n", text)
    return text.strip()[: settings.FILE_TEXT_MAX_CHARS]
