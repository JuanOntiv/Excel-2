"""Purga de la tabla `logs`.

Los eventos de seguridad (login fallido, cuotas agotadas, 403 de admin) crecen
mucho mas rapido que el log de dominio: un solo escaneo automatizado puede
dejar cientos de filas. Sin una poda periodica la tabla se vuelve el objeto mas
grande de la BD, y `hard_delete_user_admin` —que borra los logs de un usuario
fila a fila desde Python— se vuelve lento.

Uso:
    python -m app.scripts.purge_logs                 # simulacro: solo cuenta
    python -m app.scripts.purge_logs --apply         # borra (por defecto, >6 meses)
    python -m app.scripts.purge_logs --months 12 --apply
    python -m app.scripts.purge_logs --level SECURITY --months 12 --apply

Por defecto NO borra nada: hay que pasar --apply. Pensado para lanzarlo a mano
o desde un cron; no hay planificador dentro de la app.
"""
import argparse
from datetime import datetime, timedelta

from sqlalchemy import func
from sqlmodel import Session, delete, select

from app.db.db import engine
# Registra los modelos en el mapper antes de consultar.
import app.models  # noqa: F401
from app.models.logs import Log, LogLevel


def purge(months: int, level: LogLevel | None, apply: bool) -> int:
    # timedelta no sabe de meses; 30 dias por mes es suficiente para una poda
    # cuyo umbral es aproximado por definicion.
    cutoff = datetime.now() - timedelta(days=30 * months)

    with Session(engine) as session:
        count_stmt = select(func.count()).select_from(Log).where(Log.created_at < cutoff)
        if level is not None:
            count_stmt = count_stmt.where(Log.level == level)
        total = session.exec(count_stmt).one()

        scope = f"level={level.value}" if level else "todos los niveles"
        print(f"{total} registros anteriores a {cutoff:%Y-%m-%d} ({scope}).")

        if not apply:
            print("Simulacro: no se ha borrado nada. Anade --apply para ejecutarlo.")
            return total

        stmt = delete(Log).where(Log.created_at < cutoff)
        if level is not None:
            stmt = stmt.where(Log.level == level)
        session.exec(stmt)
        session.commit()
        print(f"Borrados {total} registros.")
        return total


def main() -> None:
    parser = argparse.ArgumentParser(description="Purga registros antiguos de la tabla logs.")
    parser.add_argument("--months", type=int, default=6, help="Antiguedad minima para borrar (por defecto 6).")
    parser.add_argument(
        "--level",
        choices=[lvl.value for lvl in LogLevel],
        default=None,
        help="Limitar la purga a un nivel concreto. Por defecto, todos.",
    )
    parser.add_argument("--apply", action="store_true", help="Ejecuta el borrado. Sin esto solo cuenta.")
    args = parser.parse_args()

    if args.months < 1:
        parser.error("--months debe ser >= 1")

    purge(args.months, LogLevel(args.level) if args.level else None, args.apply)


if __name__ == "__main__":
    main()
