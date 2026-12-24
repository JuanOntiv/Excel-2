"""La configuración debe servir igual en AWS, Render y Neon."""
import os
import subprocess
import sys
from pathlib import Path

import pytest

from app.db.db import engine
from app.utils.database_url import normalize_database_url

BACKEND = Path(__file__).resolve().parent.parent / "backend"


@pytest.mark.parametrize("scheme", ["postgres", "postgresql", "postgresql+psycopg2"])
def test_provider_urls_use_the_app_driver(scheme):
    rest = "user:p%40ss@host.example/db?sslmode=require"
    assert normalize_database_url(f" {scheme}://{rest}\n") == f"postgresql+psycopg2://{rest}"


def test_engine_replaces_connections_closed_by_the_server():
    """Neon suspende la base por inactividad y cierra las conexiones del pool."""
    with engine.connect() as conn:
        pid = conn.exec_driver_sql("SELECT pg_backend_pid()").scalar_one()
    with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as killer:
        # Otra conexión distinta a la del pool que se va a cerrar.
        with engine.connect() as other:
            other_pid = other.exec_driver_sql("SELECT pg_backend_pid()").scalar_one()
        assert pid != other_pid
        killer.exec_driver_sql(f"SELECT pg_terminate_backend({other_pid})")
        with engine.connect() as conn:
            assert conn.exec_driver_sql("SELECT 1").scalar_one() == 1


def test_alembic_accepts_url_encoded_passwords():
    """configparser interpreta `%`: una contraseña codificada rompía Alembic."""
    env = {**os.environ, "DATABASE_URL": "postgres://user:p%40ss@localhost/db"}
    env.pop("JWT_SECRET_KEY", None)
    result = subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head", "--sql"],
        cwd=BACKEND, env=env, capture_output=True, text=True,
    )
    assert result.returncode == 0, result.stderr


def test_cors_defaults_only_allow_local_development():
    env = {k: v for k, v in os.environ.items() if not k.startswith("CORS_")}
    code = (
        "from app.core.config import settings as s;"
        "print(s.CORS_ALLOWED_ORIGINS, s.CORS_ALLOWED_ORIGIN_REGEX)"
    )
    result = subprocess.run(
        [sys.executable, "-c", code], cwd=BACKEND, env=env,
        capture_output=True, text=True, check=True,
    )
    assert result.stdout.strip() == "['http://localhost:3000'] None"
