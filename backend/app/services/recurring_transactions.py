"""Ejecución de recurrencias compartida por el login y la tarea programada."""
from datetime import date, timedelta
from typing import Optional
from uuid import UUID

from sqlmodel import Session, select

from app.models.notifications import NotificationType, RecurringFailureNotice
from app.models.recurring_transactions import (
    RecurringTransaction,
    RecurringTransactionFrequency,
    RecurringTransactionStatus,
)
from app.models.transactions import Transaction
from app.services.notifications import create_notification
from app.services.wallet_assignment import assign_wallets_for_transaction


_FREQUENCY_TO_TIMEDELTA = {
    RecurringTransactionFrequency.DAILY: timedelta(days=1),
    RecurringTransactionFrequency.WEEKLY: timedelta(weeks=1),
    RecurringTransactionFrequency.BIWEEKLY: timedelta(weeks=2),
    RecurringTransactionFrequency.YEARLY: timedelta(days=365),
}


def _advance_date(current: date, frequency: RecurringTransactionFrequency) -> date:
    """Calcula la siguiente fecha de ejecucion segun la frecuencia.
    MONTHLY se maneja aparte porque los meses no tienen duracion fija
    (28-31 dias); se avanza por calendario, no por timedelta."""
    if frequency == RecurringTransactionFrequency.MONTHLY:
        month = current.month + 1
        year = current.year
        if month > 12:
            month = 1
            year += 1
        # Ajusta el dia si el mes destino tiene menos dias (ej. 31 -> 28/29)
        day = current.day
        while True:
            try:
                return date(year, month, day)
            except ValueError:
                day -= 1
    return current + _FREQUENCY_TO_TIMEDELTA[frequency]


def execute_one(trx: RecurringTransaction, session: Session, wallet_id: Optional[UUID] = None) -> Transaction:
    """Genera la Transaction real a partir de una recurrencia, la pasa
    por el servicio de asignacion de wallets, y avanza next_execution."""
    new_trx = Transaction(
        user_id=trx.user_id,
        name=trx.name,
        description=trx.description,
        amount=trx.amount,
        type=trx.type,
        date=trx.next_execution,
        category_id=trx.category_id,
    )
    session.add(new_trx)
    session.flush()

    assign_wallets_for_transaction(new_trx, session, manual_wallet_id=wallet_id, commit=False)

    trx.last_executed = trx.next_execution
    trx.next_execution = _advance_date(trx.next_execution, trx.frequency)
    session.add(trx)

    return new_trx


def due_automatic_filters(today: date):
    return (
        RecurringTransaction.is_active == True,
        RecurringTransaction.status == RecurringTransactionStatus.ACTIVE,
        RecurringTransaction.auto_execute == True,
        RecurringTransaction.next_execution <= today,
    )


def execute_due_recurring(
    user_id: UUID, session: Session, today: date,
) -> tuple[int, list[dict[str, str]]]:
    """Procesa hasta una fecha por recurrencia en esta invocación."""
    # PostgreSQL vuelve a comprobar el filtro tras esperar por el bloqueo.
    # El movimiento y el avance se confirman juntos antes de liberarlo.
    pending = session.exec(
        select(RecurringTransaction).where(
            RecurringTransaction.user_id == user_id,
            *due_automatic_filters(today),
        ).order_by(RecurringTransaction.id)
        .with_for_update().execution_options(populate_existing=True)
    ).all()

    created_count = 0
    errors = []

    # El orden de bloqueo usa un ID inmutable. El procesamiento conserva
    # el orden por vencimiento aunque una ejecución anterior cambie la fecha.
    for trx in sorted(pending, key=lambda row: (row.next_execution, row.id)):
        trx_id = trx.id
        due_date = trx.next_execution
        name = trx.name
        try:
            with session.begin_nested():
                execute_one(trx, session)
                create_notification(
                    session,
                    user_id=user_id,
                    type=NotificationType.RECURRING_EXECUTED,
                    title="Transacción recurrente registrada",
                    message=f'Se registró automáticamente "{trx.name}" por ${float(trx.amount):,.2f}.',
                    entity_type="recurring_transaction",
                    entity_id=trx_id,
                    commit=False,
                )
        except Exception as e:
            errors.append({"id": str(trx_id), "error": str(e)})
            if session.get(RecurringFailureNotice, (trx_id, due_date)) is None:
                session.add(RecurringFailureNotice(recurring_id=trx_id, due_date=due_date))
                create_notification(
                    session, user_id=user_id, type=NotificationType.RECURRING_FAILED,
                    title="No se pudo registrar una recurrente",
                    message=f'No se pudo registrar "{name}" para el {due_date:%d/%m/%Y}. Revisa la recurrencia.',
                    entity_type="recurring_transaction", entity_id=trx_id, commit=False,
                )
        else:
            created_count += 1

    session.commit()
    return created_count, errors
