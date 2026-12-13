#!/usr/bin/env python3
"""Generates .env files from their .env.example templates, filling in randomly
generated secrets.

Usage:
    python scripts/generate_env.py           # local dev: root, backend/ and frontend/ .env
    python scripts/generate_env.py --prod    # a server: the root .env only (all docker-compose.prod.yml reads)
    python scripts/generate_env.py --force   # regenerate and overwrite (new secrets!)

Generated: SECRET_KEY, POSTGRES_PASSWORD and BACKUP_ENCRYPTION_KEY (root .env).
Every other value is copied from the template - review it before starting.
Never re-run with --force on a server that already has data: a new SECRET_KEY
signs everyone out and breaks share links, and Postgres keeps the password it
was first created with, so the backend could no longer connect.

.env files are gitignored - this only touches local, untracked files.
"""

from __future__ import annotations

import base64
import os
import re
import secrets
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FORCE = "--force" in sys.argv[1:]
PROD = "--prod" in sys.argv[1:]

# No `$`, backtick, backslash, or `"` - scripts/init_letsencrypt.sh reads
# these files the way a shell would, and those four stay special even inside
# the double quotes every value is wrapped in below (unlike `(`, `)`, `&`, `*`,
# `!`, `#`, which double quotes neutralize fine).
DJANGO_SECRET_CHARS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#%^&*(-_=+)"
PASSWORD_CHARS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
# A template value made only of these is left unquoted; anything else (spaces,
# <, >, ;, |, ...) gets double quotes so `source .env` can't misread it.
_SHELL_SAFE = re.compile(r"[A-Za-z0-9_./:,@+=%-]*")
_ASSIGNMENT = re.compile(r"^([A-Za-z_][A-Za-z0-9_]*)=(.*)$", re.MULTILINE)


def random_string(length: int, chars: str) -> str:
    return "".join(secrets.choice(chars) for _ in range(length))


def generate_secret_key() -> str:
    return random_string(50, DJANGO_SECRET_CHARS)


def generate_password() -> str:
    # URL-safe on purpose: docker-compose.prod.yml splices it into DATABASE_URL.
    return random_string(24, PASSWORD_CHARS)


def generate_backup_key() -> str:
    # What core/crypto.py's server_key() expects: base64 of exactly 32 bytes.
    return base64.b64encode(os.urandom(32)).decode()


def _quote_if_needed(match: re.Match) -> str:
    key, value = match.group(1), match.group(2)
    if not value or value[0] in "\"'" or _SHELL_SAFE.fullmatch(value):
        return match.group(0)
    if any(char in value for char in '"$`\\'):
        # Can't be made safe by double quotes - leave it for the operator.
        return match.group(0)
    return f'{key}="{value}"'


def write_env(directory: Path, replacements: dict[str, str]) -> None:
    example_path = directory / ".env.example"
    env_path = directory / ".env"
    label = env_path.relative_to(ROOT).as_posix()

    if not example_path.exists():
        print(f"skip    {label} (no .env.example found)")
        return
    if env_path.exists() and not FORCE:
        print(f"skip    {label} (already exists, use --force to overwrite)")
        return

    content = example_path.read_text(encoding="utf-8")
    content = _ASSIGNMENT.sub(_quote_if_needed, content)
    for key, value in replacements.items():
        pattern = re.compile(rf"^{re.escape(key)}=.*$", re.MULTILINE)
        # Quoted so shell-special characters in the generated value (see
        # DJANGO_SECRET_CHARS above) are inert wherever this file gets read -
        # `source .env`, Docker Compose, etc. A lambda replacement (not a
        # plain string) avoids re.sub treating a stray `\` in the value as a
        # backreference.
        line = f'{key}="{value}"'
        if pattern.search(content):
            content = pattern.sub(lambda _m, line=line: line, content)
        else:
            content = content.rstrip("\n") + f"\n{line}\n"

    env_path.write_text(content, encoding="utf-8")
    if os.name == "posix":
        env_path.chmod(0o600)  # holds every secret of the deployment
    print(f"created {label}")


def main() -> None:
    secret_key = generate_secret_key()

    # Root .env drives docker-compose directly (SECRET_KEY / POSTGRES_PASSWORD /
    # BACKUP_ENCRYPTION_KEY are interpolated straight into the service environment).
    root = {
        "SECRET_KEY": secret_key,
        "POSTGRES_PASSWORD": generate_password(),
        "BACKUP_ENCRYPTION_KEY": generate_backup_key(),
    }
    if PROD:
        # docker-compose.prod.yml forces DEBUG off anyway; say so in the file too.
        root["DEBUG"] = "False"
    write_env(ROOT, root)

    if PROD:
        print("\n--prod: skipped backend/.env and frontend/.env (production never reads them).")
    else:
        # backend/.env is only read for non-docker (bare manage.py) runs; only the
        # secret key needs a real value, DATABASE_URL stays as the documented example.
        write_env(ROOT / "backend", {"SECRET_KEY": secret_key})
        # frontend/.env has no secrets to generate, just copy the template through.
        write_env(ROOT / "frontend", {})

    print("\nDone. Review the generated .env files before running docker compose / manage.py.")


if __name__ == "__main__":
    main()
