"""Test helpers for building PDFs (used by files/ and knowledge/ tests)."""

import io
import zlib

from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, EncodedStreamObject, NameObject


def make_pdf(*page_texts: str, password: str | None = None, content: bytes | None = None, flate: bool = False) -> bytes:
    """A PDF with one page per text (Helvetica, ASCII only). No texts gives one blank
    page; `content` replaces the first page's content stream, Flate-compressed if
    `flate` (how a decompression bomb is built)."""
    writer = PdfWriter()
    font = writer._add_object(
        DictionaryObject(
            {
                NameObject("/Type"): NameObject("/Font"),
                NameObject("/Subtype"): NameObject("/Type1"),
                NameObject("/BaseFont"): NameObject("/Helvetica"),
            }
        )
    )
    for index, text in enumerate(page_texts or [""]):
        page = writer.add_blank_page(612, 792)
        page[NameObject("/Resources")] = DictionaryObject(
            {NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})}
        )
        stream = DecodedStreamObject()
        if content is not None and index == 0 and flate:
            stream = EncodedStreamObject()
            stream._data = zlib.compress(content, 9)
            stream[NameObject("/Filter")] = NameObject("/FlateDecode")
        elif content is not None and index == 0:
            stream.set_data(content)
        elif text:
            stream.set_data(f"BT /F1 12 Tf 72 720 Td ({text}) Tj ET".encode("latin-1"))
        page[NameObject("/Contents")] = writer._add_object(stream)
    if password:
        writer.encrypt(user_password=password, owner_password=password + "-owner")
    buffer = io.BytesIO()
    writer.write(buffer)
    return buffer.getvalue()
