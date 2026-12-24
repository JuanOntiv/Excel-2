"""Normaliza DATABASE_URL. La usan core/config.py y migrations/env.py.

Sin imports de la app a propósito: Alembic debe poder migrar sin
JWT_SECRET_KEY ni el resto de la configuración.
"""

_DRIVER = "postgresql+psycopg2://"


def normalize_database_url(raw: str) -> str:
    """Los proveedores entregan `postgres://` o `postgresql://`. SQLAlchemy 2
    rechaza el primero, así que ambos se llevan al driver que usa la app."""
    url = raw.strip()
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return _DRIVER + url[len(prefix):]
    return url
