"""Reads one PDF from stdin and writes {"status": ..., "text": ...} as JSON to stdout.

Runs as its own short-lived process, never imported by the app - see
text_extraction.extract_pdf_text, which starts it with `python -I` (so no project
modules, PYTHON* variables or current directory are on its path) under OS limits on
memory, CPU time and file writes. A PDF built to exhaust memory or loop forever can
only kill this process; the caller just records the file as FAILED.

Only the text layer is read. Embedded files, forms, JavaScript and actions in the PDF
are never opened or run, and password-protected files are not unlocked.

Usage: python -I -B pdf_text_worker.py <max_pages> <max_chars> < file.pdf
"""

import io
import json
import sys


def main() -> int:
    max_pages = int(sys.argv[1])
    max_chars = int(sys.argv[2])
    data = sys.stdin.buffer.read()

    from pypdf import PdfReader, overwrite_configuration
    from pypdf.errors import FileNotDecryptedError

    # Tighter than pypdf's defaults (75 MB per decompressed stream): a text layer
    # never needs this much, and the OS memory limit is the backstop beyond it.
    overwrite_configuration(
        zlib_maximum_output_length=20_000_000,
        lzw_maximum_output_length=20_000_000,
        run_length_maximum_output_length=20_000_000,
        brotli_maximum_output_length=20_000_000,
        array_based_stream_maximum_output_length=20_000_000,
        image_maximum_buffer_size=20_000_000,
        embedded_files_maximum_count=0,
        embedded_files_maximum_output_length=0,
    )

    try:
        # Opening a PDF that only has an owner password (no password to view) works
        # as it would in any viewer; one that needs a password to open raises below.
        reader = PdfReader(io.BytesIO(data))
        parts: list[str] = []
        total = 0
        for index, page in enumerate(reader.pages):
            if index >= max_pages:
                break
            text = page.extract_text() or ""
            parts.append(text)
            total += len(text)
            if total >= max_chars:
                break
    except FileNotDecryptedError:
        return _emit("encrypted")
    except Exception:  # noqa: BLE001 - malformed input surfaces as all kinds of errors
        # Includes pypdf's LimitReachedError (a decompression-size cap), MemoryError
        # under the OS limit and RecursionError from deeply nested objects.
        return _emit("unreadable")

    return _emit("ok", "\n".join(parts)[:max_chars])


def _emit(status: str, text: str = "") -> int:
    json.dump({"status": status, "text": text}, sys.stdout)
    return 0


if __name__ == "__main__":
    sys.exit(main())
