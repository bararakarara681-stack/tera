#!/usr/bin/env python3
"""Local Compose backup. Run from the Compose project directory."""
import fcntl
import hashlib
import json
import os
import re
import subprocess
import sys
import tarfile
import tempfile
from datetime import datetime, timezone
from pathlib import Path

EXEC = ["docker", "compose", "--profile", "app", "exec", "-T"]
PG = EXEC + ["postgres", "sh", "-ec",
             'exec "$@" -U "$POSTGRES_USER" -d "$POSTGRES_DB"', "sh"]


def dump(path):
    # Keep the transaction exporting the snapshot open until pg_dump finishes.
    with subprocess.Popen(PG + ["psql", "-XqAt", "-v", "ON_ERROR_STOP=1"],
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL, text=True) as session:
        session.stdin.write("""
            BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
            SET LOCAL idle_in_transaction_session_timeout = '55min';
            SELECT pg_export_snapshot();
        """)
        session.stdin.flush()
        snapshot = session.stdout.readline().strip()
        if not re.fullmatch(r"[0-9a-fA-F-]+", snapshot):
            raise ValueError("Brak migawki PostgreSQL")
        with path.open("xb") as out:
            subprocess.run(PG + ["pg_dump", "-Fc", "--snapshot", snapshot],
                           stdout=out, stderr=subprocess.DEVNULL, check=True)
        rows, _ = session.communicate("""
            SELECT json_build_array(file_path, sha256) FROM project_photos;
            COMMIT;
        """)
        if session.returncode:
            raise ValueError("Nie można pobrać manifestu zdjęć")
    return [json.loads(row) for row in rows.splitlines()]


def check_storage(path, photos):
    expected = {"storage/media/processed/" + name: digest for name, digest in photos}
    if len(expected) != len(photos):
        raise ValueError("Powtórzona ścieżka zdjęcia")
    with tarfile.open(path, "r|") as archive:
        for item in archive:
            if (not (item.isdir() or item.isfile()) or ".." in Path(item.name).parts
                    or Path(item.name).parts[:1] != ("storage",)):
                raise ValueError("Niebezpieczny wpis w archiwum")
            if item.name in expected:
                with archive.extractfile(item) as image:
                    if hashlib.file_digest(image, "sha256").hexdigest() != expected.pop(item.name):
                        raise ValueError("Błędna suma SHA-256 zdjęcia")
    if expected:
        raise ValueError("Brakuje zdjęć z migawki PostgreSQL")


def backup():
    os.umask(0o077)
    root = Path(os.environ.get("BACKUP_DIR", ""))
    if (not root.is_absolute() or root.is_symlink() or not root.is_dir()
            or root.resolve().is_relative_to(Path(__file__).resolve().parents[1])
            or root.stat().st_uid != os.geteuid() or root.stat().st_mode & 0o077):
        raise ValueError("Wymagany własny prywatny BACKUP_DIR poza repozytorium")
    lock = os.open(root, os.O_DIRECTORY)
    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    with tempfile.TemporaryDirectory(dir=root, prefix=".partial-") as temp:
        stage = Path(temp)
        timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        database = stage / "database.dump"
        storage = stage / "storage.tar"
        photos = dump(database)
        with storage.open("xb") as out:
            subprocess.run(EXEC + ["web", "tar", "-C", "/app", "-cf", "-", "storage"],
                           stdout=out, stderr=subprocess.DEVNULL, check=True)
        check_storage(storage, photos)
        with (stage / "SHA256SUMS").open("x") as manifest:
            for path in [database, storage]:
                with path.open("rb") as stream:
                    digest = hashlib.file_digest(stream, "sha256").hexdigest()
                    print(digest, path.name, sep="  ", file=manifest)
        target = root / f"studio-{timestamp}-{stage.name.removeprefix('.partial-')}"
        if os.path.lexists(target):
            raise FileExistsError()
        stage.rename(target)
    print("Zapisano kopię UTC", timestamp)


if __name__ == "__main__":
    try:
        backup()
    except (OSError, ValueError, tarfile.TarError, subprocess.SubprocessError) as error:
        print("Kopia nie powiodła się:", str(error) if type(error) is ValueError
              else type(error).__name__, file=sys.stderr)
        sys.exit(1)
