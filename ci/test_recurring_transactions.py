from datetime import date, timedelta
from uuid import UUID

from sqlalchemy import text
from sqlmodel import select

from app.models import Category, CategoryType
from app.models.recurring_transactions import RecurringTransaction
from app.models.transactions import Transaction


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
        for expected_count in (2, 0):
            response = client.post("/recurring-transactions/execute-pending", headers=headers)
            assert response.status_code == 200, response.text
            result = response.json()
            assert result["message"] == f"Executed {expected_count} pending recurring transactions"
            assert result["executed"] == expected_count
            assert len(result["errors"]) == 1
            assert result["errors"][0]["id"] == recurring_ids["Fallida"]
            assert "reject_failed_execution" in result["errors"][0]["error"]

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
    finally:
        db_session.rollback()
        db_session.execute(text("ALTER TABLE recurring_transactions DROP CONSTRAINT reject_failed_execution"))
        db_session.commit()
