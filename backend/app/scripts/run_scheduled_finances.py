"""Procesa recurrencias automáticas y metas vencidas desde un cron externo."""
import logging
from datetime import date

from sqlalchemy import or_
from sqlmodel import Session, select

import app.models  # noqa: F401
from app.db.db import engine
from app.models.goals import Goal
from app.models.recurring_transactions import RecurringTransaction
from app.models.users import User
from app.services.goals import evaluate_goal_completions, expired_goal_filters, flag_expired_goals
from app.services.recurring_transactions import due_automatic_filters, execute_due_recurring

logger = logging.getLogger(__name__)


def main() -> int:
    today = date.today()
    due_recurring = select(RecurringTransaction.id).where(
        RecurringTransaction.user_id == User.id,
        *due_automatic_filters(today),
    ).exists()
    expired_goals = select(Goal.id).where(
        Goal.user_id == User.id,
        *expired_goal_filters(today),
    ).exists()

    with Session(engine) as session:
        user_ids = session.exec(
            select(User.id).where(User.is_active == True, or_(due_recurring, expired_goals))
        ).all()

    total_executed = 0
    failed = False
    for user_id in user_ids:
        try:
            with Session(engine) as session:
                executed, errors = execute_due_recurring(user_id, session, today)
                total_executed += executed
                for error in errors:
                    logger.error("Falló la recurrencia %s: %s", error["id"], error["error"])
                    failed = True

                evaluate_goal_completions(user_id, session)
                flag_expired_goals(user_id, session, today=today)
        except Exception:
            logger.exception("Falló la tarea programada para el usuario %s", user_id)
            failed = True

    logger.info("Recurrencias automáticas registradas: %d", total_executed)
    return int(failed)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    raise SystemExit(main())
