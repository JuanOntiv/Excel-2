#!/bin/sh
# Arranque del contenedor en cualquier proveedor. Si la migración falla, la API
# no arranca: es preferible a servir código nuevo sobre un esquema viejo.
set -e

alembic upgrade head

# exec: uvicorn queda como PID 1 y recibe el SIGTERM del proveedor.
# FORWARDED_ALLOW_IPS lo lee uvicorn del entorno (ver docs/SECURITY.md).
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}"
