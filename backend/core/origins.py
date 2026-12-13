"""Turns the CORS_ALLOWED_ORIGINS environment value into exact browser origins.

Operators often write the bare domain ("athar.example.com") or paste the URL
with a trailing slash. django-cors-headers rejects both at startup, and the
backend then restarts in a loop with nothing but a system-check error. A bare
host is read as https (production always serves HTTPS). A trailing slash is
dropped. Anything else that isn't a plain scheme://host[:port] still stops
startup, with a message that names the setting and shows the expected form.
"""

from urllib.parse import urlsplit

from django.core.exceptions import ImproperlyConfigured


def normalize_origins(values: list[str]) -> list[str]:
    origins = []
    for raw in values:
        value = raw.strip()
        if not value:
            continue
        candidate = value if "://" in value else f"https://{value}"
        parts = urlsplit(candidate)
        if (
            parts.scheme not in ("http", "https")
            or not parts.netloc
            or parts.path not in ("", "/")
            or parts.query
            or parts.fragment
        ):
            raise ImproperlyConfigured(
                f"CORS_ALLOWED_ORIGINS entry {value!r} isn't an origin. Use the scheme and host only, "
                "e.g. https://athar.example.com (comma-separated for several)."
            )
        origins.append(f"{parts.scheme}://{parts.netloc.lower()}")
    return origins
