import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
from threading import Barrier
from uuid import UUID

from sqlalchemy import event, text
from sqlmodel import select

from app.db.db import engine
from app.models import Category, CategoryType
from app.models.goals import Goal, GoalStatus, GoalType
from app.models.notifications import Notification, NotificationType
from app.models.recurring_transactions import (
    RecurringTransaction,
    RecurringTransactionFrequency,
    RecurringTransactionStatus,
    RecurringTransactionType,
)
from app.scripts.run_scheduled_finances import main as run_scheduled_finances
from app.models.transactions import Transaction


def test_manual_pending_dates_can_be_confirmed_or_skipped_once(client, db_session, make_user, login):
    user = make_user()
    other = make_user(mail="other@test.com")
    headers = login(user["mail"], user["password"])
    other_headers = login(other["mail"], other["password"])
    category = Category(name="Ingreso", type=CategoryType.INCOME)
    first = date.today() - timedelta(days=14)
    recurring = _recurring(UUID(user["id"]), category.id, "Pendiente", first, auto_execute=False)
    db_session.add(category)
    db_session.flush()
    db_session.add(recurring)
    db_session.commit()
    path = f"/recurring-transactions/{recurring.id}/resolve-pending"
    assert client.post(path, headers=other_headers, json={"due_date": first.isoformat()}).status_code == 404
    skipped = client.post(path, headers=headers, json={"due_date": first.isoformat(), "skip": True})
    assert skipped.status_code == 200
    assert skipped.json()["next_execution"] == (first + timedelta(weeks=1)).isoformat()
    assert db_session.exec(select(Transaction)).all() == []
    assert client.post(path, headers=headers, json={"due_date": first.isoformat()}).status_code == 409
    second = first + timedelta(weeks=1)
    confirmed = client.post(path, headers=headers, json={"due_date": second.isoformat()})
    assert confirmed.status_code == 200
    assert confirmed.json()["next_execution"] == date.today().isoformat()
    movements = db_session.exec(select(Transaction)).all()
    assert len(movements) == 1 and movements[0].date == second
    notices = db_session.exec(select(Notification).where(Notification.user_id == UUID(user["id"]))).all()
    assert [notice.type for notice in notices] == [NotificationType.TRANSACTION_CREATED]
    assert notices[0].entity_id == movements[0].id


def test_execute_pending_isolates_flush_failure_and_can_retry(client, db_session, make_user, login):
    user = make_user()
    user_id = UUID(user["id"])
    headers = login(user["mail"], user["password"])
    category = Category(name="Ingresos recurrentes", type=CategoryType.INCOME)
    db_session.add(category)
    db_session.commit()
    category_id = str(category.id)

    today = date.today()
    schedule = {
        "Primera": today - timedelta(days=2),
        "Fallida": today - timedelta(days=1),
        "Última": today,
    }
    recurring_ids = {}
    for name, due in schedule.items():
        response = client.post(
            "/recurring-transactions/",
            headers=headers,
            json={
                "name": name,
                "type": "income",
                "amount": 10,
                "frequency": "Weekly",
                "start_date": due.isoformat(),
                "category_id": category_id,
            },
        )
        assert response.status_code == 201, response.text
        recurring_ids[name] = response.json()["id"]

    # Falla al actualizar la fecha, después de insertar el movimiento.
    db_session.execute(text("""
        ALTER TABLE recurring_transactions ADD CONSTRAINT reject_failed_execution
        CHECK (name <> 'Fallida' OR last_executed IS NULL)
    """))
    db_session.commit()

    movements_query = select(Transaction.name, Transaction.date, Transaction.id).where(
        Transaction.user_id == user_id
    ).order_by(Transaction.date)
    dates_query = select(
        RecurringTransaction.name, RecurringTransaction.next_execution, RecurringTransaction.last_executed
    ).where(RecurringTransaction.user_id == user_id)

    try:
        for attempt, expected_count in enumerate((2, 0, 0)):
            response = client.post("/recurring-transactions/execute-pending", headers=headers)
            assert response.status_code == 200, response.text
            result = response.json()
            assert result["message"] == f"Executed {expected_count} pending recurring transactions"
            assert result["executed"] == expected_count
            assert len(result["errors"]) == 1
            assert result["errors"][0]["id"] == recurring_ids["Fallida"]
            assert "reject_failed_execution" in result["errors"][0]["error"]
            notices = [n for n in client.get("/notifications/", headers=headers).json()
                       if n["type"] == "RECURRING_FAILED"]
            if attempt < 2:
                assert len(notices) == 1
                if attempt == 0:
                    assert client.post(f"/notifications/{notices[0]['id']}/read", headers=headers).status_code == 200
                else:
                    assert client.delete(f"/notifications/{notices[0]['id']}", headers=headers).status_code == 200
            else:
                assert notices == []

            movements = db_session.exec(movements_query).all()
            assert [(name, due) for name, due, _ in movements] == [
                ("Primera", schedule["Primera"]),
                ("Última", schedule["Última"]),
            ]
            if expected_count == 2:
                saved_movements = movements
            else:
                assert movements == saved_movements
            assert {name: (next_date, last_date) for name, next_date, last_date in db_session.exec(dates_query)} == {
                "Primera": (schedule["Primera"] + timedelta(weeks=1), schedule["Primera"]),
                "Fallida": (schedule["Fallida"], None),
                "Última": (schedule["Última"] + timedelta(weeks=1), schedule["Última"]),
            }
        db_session.execute(text("UPDATE recurring_transactions SET next_execution = :due WHERE id = :id"),
                           {"due": today, "id": UUID(recurring_ids["Fallida"])})
        db_session.commit()
        assert client.post("/recurring-transactions/execute-pending", headers=headers).json()["executed"] == 0
        notices = [n for n in client.get("/notifications/", headers=headers).json()
                   if n["type"] == "RECURRING_FAILED"]
        assert len(notices) == 1 and today.strftime("%d/%m/%Y") in notices[0]["message"]
    finally:
        db_session.rollback()
        db_session.execute(text("ALTER TABLE recurring_transactions DROP CONSTRAINT reject_failed_execution"))
        db_session.commit()


def _recurring(user_id, category_id, name, due, **options):
    return RecurringTransaction(
        user_id=user_id,
        category_id=category_id,
        name=name,
        type=RecurringTransactionType.INCOME,
        amount=10,
        frequency=RecurringTransactionFrequency.WEEKLY,
        start_date=due,
        next_execution=due,
        **options,
    )


def test_scheduled_command_runs_without_login_and_can_retry(db_session, make_user):
    owner = UUID(make_user()["id"])
    goal_only_owner = UUID(make_user(mail="goal@test.com")["id"])
    inactive_owner = UUID(make_user(mail="inactive@test.com", is_active=False)["id"])
    category = Category(name="Ingresos", type=CategoryType.INCOME)
    today = date.today()
    yesterday = today - timedelta(days=1)
    tomorrow = today + timedelta(days=1)
    automatic = _recurring(owner, category.id, "Automática", yesterday)
    excluded = [
        _recurring(owner, category.id, "Manual", yesterday, auto_execute=False),
        _recurring(owner, category.id, "Pausada", yesterday, status=RecurringTransactionStatus.PAUSED),
        _recurring(owner, category.id, "Cancelada", yesterday, status=RecurringTransactionStatus.CANCELLED),
        _recurring(owner, category.id, "Eliminada", yesterday, is_active=False),
        _recurring(owner, category.id, "Futura", tomorrow),
        _recurring(inactive_owner, category.id, "Cuenta inactiva", yesterday),
    ]
    goals = [
        Goal(user_id=owner, name="Ingreso recurrente", goal_type=GoalType.INCOME,
             target_amount=10, start_date=yesterday, end_date=yesterday),
        Goal(user_id=goal_only_owner, name="Ahorro", goal_type=GoalType.SAVINGS,
             target_amount=100, start_date=yesterday, end_date=yesterday),
        Goal(user_id=goal_only_owner, name="Presupuesto", goal_type=GoalType.EXPENSE_LIMIT,
             target_amount=100, start_date=yesterday, end_date=yesterday),
        Goal(user_id=goal_only_owner, name="Vigente hasta hoy", goal_type=GoalType.INCOME,
             target_amount=100, start_date=yesterday, end_date=today),
    ]
    recurring_id = automatic.id
    goal_ids = [goal.id for goal in goals]
    excluded_dates = {recurring.id: recurring.next_execution for recurring in excluded}
    db_session.add(category)
    db_session.flush()
    db_session.add_all([automatic, *excluded, *goals])
    db_session.commit()

    command = [sys.executable, "-m", "app.scripts.run_scheduled_finances"]
    backend = Path(__file__).resolve().parents[1] / "backend"
    for expected in (1, 0):
        result = subprocess.run(command, cwd=backend, capture_output=True, text=True, timeout=15)
        assert result.returncode == 0, result.stderr
        assert f"Recurrencias automáticas registradas: {expected}" in result.stderr

        movements = db_session.exec(select(Transaction.id, Transaction.user_id, Transaction.date)).all()
        assert [(user_id, due) for _, user_id, due in movements] == [(owner, yesterday)]
        if expected == 1:
            saved_movements = movements
        else:
            assert movements == saved_movements

    db_session.refresh(automatic)
    assert automatic.last_executed == yesterday
    assert automatic.next_execution == yesterday + timedelta(weeks=1)
    for recurring in excluded:
        db_session.refresh(recurring)
        assert recurring.last_executed is None
        assert recurring.next_execution == excluded_dates[recurring.id]

    for goal, status in zip(goals, (GoalStatus.ACHIEVED, GoalStatus.FAILED, GoalStatus.ACHIEVED, GoalStatus.ACTIVE)):
        db_session.refresh(goal)
        assert goal.status == status

    notifications = db_session.exec(select(Notification.entity_id, Notification.type)).all()
    assert len(notifications) == 4
    assert dict(notifications) == {
        recurring_id: NotificationType.RECURRING_EXECUTED,
        goal_ids[0]: NotificationType.GOAL_ACHIEVED,
        goal_ids[1]: NotificationType.GOAL_FAILED,
        goal_ids[2]: NotificationType.GOAL_ACHIEVED,
    }


def test_scheduled_execution_and_login_can_overlap(client, db_session, make_user, login):
    user = make_user()
    user_id = UUID(user["id"])
    headers = login(user["mail"], user["password"])
    category = Category(name="Ingresos", type=CategoryType.INCOME)
    yesterday = date.today() - timedelta(days=1)
    recurring = _recurring(user_id, category.id, "Automática", yesterday)
    goal = Goal(user_id=user_id, name="Ahorro", goal_type=GoalType.SAVINGS,
                target_amount=100, start_date=yesterday, end_date=yesterday)
    goal_id = goal.id

    db_session.add(category)
    db_session.flush()
    db_session.add_all([recurring, goal])
    db_session.commit()

    # Obliga a ambas rutas a alcanzar la misma consulta antes de adquirir el bloqueo.
    barrier = Barrier(2, timeout=10)

    def synchronize_select(conn, cursor, statement, parameters, context, executemany):
        if "FROM recurring_transactions" in statement and "FOR UPDATE" in statement:
            barrier.wait()

    event.listen(engine, "before_cursor_execute", synchronize_select)
    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            scheduled = pool.submit(run_scheduled_finances)
            request = pool.submit(client.post, "/recurring-transactions/execute-pending", headers=headers)
            response = request.result(timeout=15)
            assert scheduled.result(timeout=15) == 0
    finally:
        event.remove(engine, "before_cursor_execute", synchronize_select)

    assert response.status_code == 200, response.text
    assert response.json()["errors"] is None
    assert len(db_session.exec(select(Transaction.id)).all()) == 1
    assert db_session.exec(select(Notification.type).where(Notification.entity_id == goal_id)).all() == [
        NotificationType.GOAL_FAILED
    ]
    db_session.refresh(goal)
    assert goal.status == GoalStatus.FAILED
