"""Regresion del downgrade del ENUM con datos en PostgreSQL."""
import os
from pathlib import Path
import subprocess
import sys
from uuid import uuid4

from sqlalchemy import create_engine, text

from app.db.db import engine


OLD_VALUES = (
    "RECURRING_EXECUTED", "RECURRING_PENDING", "GOAL_ACHIEVED",
    "GOAL_EXCEEDED", "GOAL_FAILED",
)
NEW_VALUES = (
    "SECURITY_PASSWORD_CHANGED", "SECURITY_ADMIN_PASSWORD_RESET",
    "SECURITY_ACCOUNT_DEACTIVATED",
)
BACKEND = Path(__file__).resolve().parents[1] / "backend"


def test_security_notification_enum_downgrade_and_reupgrade():
    # Un esquema propio evita alterar el esquema que usa el resto de la suite.
    schema = f"migration_test_{uuid4().hex}"
    with engine.begin() as connection:
        connection.execute(text(f'CREATE SCHEMA "{schema}"'))
    migration_env = os.environ.copy()
    migration_env["PGOPTIONS"] = f"-csearch_path={schema}"
    isolated = create_engine(engine.url, connect_args={"options": f"-csearch_path={schema}"})

    def migrate(action, revision):
        subprocess.run(
            [sys.executable, "-m", "alembic", "-c", "alembic.ini", action, revision],
            cwd=BACKEND, env=migration_env, check=True, capture_output=True, text=True,
        )

    def rows(connection):
        return connection.execute(text("SELECT id, type::text, title FROM notifications ORDER BY title")).all()

    def labels(connection):
        return connection.execute(text(
            "SELECT e.enumlabel FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid "
            "JOIN pg_namespace n ON n.oid = t.typnamespace "
            "WHERE t.typname = 'notificationtype' AND n.nspname = :schema ORDER BY e.enumsortorder"
        ), {"schema": schema}).scalars().all()

    try:
        migrate("upgrade", "c3e8a5b71d94")
        user_id = uuid4()
        with isolated.begin() as connection:
            connection.execute(text(
                "INSERT INTO users (id, name, mail, password, is_active, is_admin, created_at, updated_at) "
                "VALUES (:id, 'Test', 'migration@example.test', 'unused', true, false, now(), now())"
            ), {"id": user_id})
            for value in OLD_VALUES + NEW_VALUES:
                connection.execute(text(
                    "INSERT INTO notifications (id, user_id, type, title, message, is_read, created_at) "
                    "VALUES (:id, :user_id, CAST(:type AS notificationtype), :type, 'test', false, now())"
                ), {"id": uuid4(), "user_id": user_id, "type": value})
            before = rows(connection)
            assert set(labels(connection)) == set(OLD_VALUES + NEW_VALUES)

        migrate("downgrade", "b7f1c9d2a4e0")
        with isolated.connect() as connection:
            remaining = rows(connection)
            assert remaining == [row for row in before if row[1] in OLD_VALUES]
            assert labels(connection) == list(OLD_VALUES)
            assert connection.execute(text("SELECT count(*) FROM users")).scalar_one() == 1

        migrate("upgrade", "c3e8a5b71d94")
        with isolated.begin() as connection:
            assert rows(connection) == remaining
            assert set(labels(connection)) == set(OLD_VALUES + NEW_VALUES)
            for value in NEW_VALUES:
                connection.execute(text(
                    "INSERT INTO notifications (id, user_id, type, title, message, is_read, created_at) "
                    "VALUES (:id, :user_id, CAST(:type AS notificationtype), :type, 'test', false, now())"
                ), {"id": uuid4(), "user_id": user_id, "type": value})
            assert {row[1] for row in rows(connection)} == set(OLD_VALUES + NEW_VALUES)
    finally:
        isolated.dispose()
        with engine.begin() as connection:
            connection.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
