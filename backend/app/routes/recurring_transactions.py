from datetime import datetime, date
from uuid import UUID
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, select

from app.db.db import get_session
from app.models.recurring_transactions import (
    RecurringTransaction,
    RecurringTransactionCreate,
    RecurringTransactionUpdate,
    RecurringTransactionRead,
    RecurringTransactionStatus,
)
from app.models.users import User
from app.models.categories import Category, CategoryType
from app.models.wallets import Wallet
from app.models.logs import LogAction, LogLevel
from app.auth.dependencies import get_current_user
from app.utils.logs_decorator import log_action, SKIP_LOG
from app.services.recurring_transactions import execute_due_recurring, execute_one, _advance_date
from sqlmodel import SQLModel
from app.services.notifications import create_notification, notify_transaction
from app.services.goals import flag_expired_goals
from app.models.notifications import NotificationType
from app.core.rate_limits import Tier, rate_limit

# Cuota de escritura para todo el router (los GET no consumen, ver
# core/rate_limits.py).
router = APIRouter(
    prefix="/recurring-transactions",
    tags=["Recurring Transactions"],
    dependencies=[Depends(rate_limit(Tier.WRITE))],
)

# execute-pending va en un router propio y SOLO en el tier SYSTEM. El frontend
# lo dispara en cada login (AuthContext.login), asi que si compartiera el
# bucket de escritura, abrir varias pestanas gastaria cuota sin que el usuario
# haga nada: un DoS auto-infligido. Con bucket propio, agotarlo no impide
# seguir usando la app.
system_router = APIRouter(
    prefix="/recurring-transactions",
    tags=["Recurring Transactions"],
    dependencies=[Depends(rate_limit(Tier.SYSTEM))],
)


def _execute_pending_detail(result, kwargs):
    """execute-pending corre en cada login: solo tiene sentido registrarlo
    cuando realmente genero transacciones."""
    count = result.get("executed", 0) if isinstance(result, dict) else 0
    if not count:
        return SKIP_LOG
    return f"{count} recurrente{'s' if count != 1 else ''} ejecutada{'s' if count != 1 else ''}"


def _validate_category_for_recurring(category: Category, recurring_type, current_user: User) -> None:
    if not category or not category.is_active:
        raise HTTPException(404, "Category not found")
    if category.user_id is not None and category.user_id != current_user.id:
        raise HTTPException(403, "Category not yours")
    if category.type != CategoryType.BOTH and category.type.value != recurring_type.value:
        raise HTTPException(
            400,
            f"Category type '{category.type.value}' does not match recurring transaction type '{recurring_type.value}'",
        )


@router.post("/", response_model=RecurringTransactionRead, status_code=status.HTTP_201_CREATED)
@log_action(action=LogAction.CREATE, table="recurring_transactions")
def create_recurring(
    trx_in: RecurringTransactionCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    category = session.get(Category, trx_in.category_id)
    _validate_category_for_recurring(category, trx_in.type, current_user)

    if trx_in.wallet_id:
        wallet = session.get(Wallet, trx_in.wallet_id)
        if not wallet or not wallet.is_active or wallet.user_id != current_user.id:
            raise HTTPException(404, "Wallet not found")

    new_recurring = RecurringTransaction(
        user_id=current_user.id,
        name=trx_in.name,
        description=trx_in.description,
        amount=trx_in.amount,
        type=trx_in.type,
        frequency=trx_in.frequency,
        start_date=trx_in.start_date,
        next_execution=trx_in.start_date,  # la primera ejecucion es en start_date
        auto_execute=trx_in.auto_execute,
        category_id=trx_in.category_id,
        status=RecurringTransactionStatus.ACTIVE,
    )
    session.add(new_recurring)
    session.commit()
    session.refresh(new_recurring)
    return new_recurring


@router.get("/", response_model=List[RecurringTransactionRead])
def list_recurring(
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
    skip: int = 0,
    limit: int = 100,
    status_filter: Optional[RecurringTransactionStatus] = None,
):
    query = select(RecurringTransaction).where(
        RecurringTransaction.user_id == current_user.id,
        RecurringTransaction.is_active == True,
    )
    if status_filter:
        query = query.where(RecurringTransaction.status == status_filter)
    # Sin ORDER BY, skip/limit paginan sobre un orden arbitrario de Postgres:
    # una pagina puede repetir o saltarse filas. El desempate por id es lo que
    # hace estable la paginacion, no created_at por si solo.
    query = query.order_by(
        RecurringTransaction.created_at.desc(),
        RecurringTransaction.id.desc(),
    )
    return session.exec(query.offset(skip).limit(limit)).all()


@router.get("/{trx_id}", response_model=RecurringTransactionRead)
def get_recurring(
    trx_id: UUID,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    trx = session.get(RecurringTransaction, trx_id)
    if not trx or not trx.is_active or trx.user_id != current_user.id:
        raise HTTPException(404, "Recurring transaction not found")
    return trx


@router.patch("/{trx_id}", response_model=RecurringTransactionRead)
@log_action(action=LogAction.UPDATE, table="recurring_transactions")
def update_recurring(
    trx_id: UUID,
    trx_in: RecurringTransactionUpdate,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    trx = session.get(RecurringTransaction, trx_id)
    if not trx or not trx.is_active or trx.user_id != current_user.id:
        raise HTTPException(404, "Recurring transaction not found")

    update_data = trx_in.model_dump(exclude_unset=True)
    update_data.pop("wallet_id", None)  # se usa solo al ejecutar, no se persiste aqui

    if "category_id" in update_data:
        category = session.get(Category, update_data["category_id"])
        final_type = update_data.get("type", trx.type)
        _validate_category_for_recurring(category, final_type, current_user)

    for key, value in update_data.items():
        setattr(trx, key, value)
    trx.updated_at = datetime.now()
    session.add(trx)
    session.commit()
    session.refresh(trx)
    return trx


@router.delete("/{trx_id}", status_code=200)
@log_action(action=LogAction.DELETE, level=LogLevel.WARNING, table="recurring_transactions")
def cancel_recurring(
    trx_id: UUID,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Cancela la recurrencia (status=Cancelled), distinto del soft
    delete (is_active). Conserva el historial pero deja de ejecutarse."""
    trx = session.get(RecurringTransaction, trx_id)
    if not trx or not trx.is_active or trx.user_id != current_user.id:
        raise HTTPException(404, "Recurring transaction not found")

    trx.status = RecurringTransactionStatus.CANCELLED
    trx.updated_at = datetime.now()
    session.add(trx)
    session.commit()
    return {"message": "Recurring transaction cancelled", "name": trx.name}


@router.post("/{trx_id}/pause", response_model=RecurringTransactionRead)
@log_action(action=LogAction.UPDATE, table="recurring_transactions")
def pause_recurring(
    trx_id: UUID,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    trx = session.get(RecurringTransaction, trx_id)
    if not trx or not trx.is_active or trx.user_id != current_user.id:
        raise HTTPException(404, "Recurring transaction not found")
    if trx.status == RecurringTransactionStatus.CANCELLED:
        raise HTTPException(400, "Cannot pause a cancelled recurring transaction")

    trx.status = RecurringTransactionStatus.PAUSED
    trx.updated_at = datetime.now()
    session.add(trx)
    session.commit()
    session.refresh(trx)
    return trx


@router.post("/{trx_id}/resume", response_model=RecurringTransactionRead)
@log_action(action=LogAction.UPDATE, table="recurring_transactions")
def resume_recurring(
    trx_id: UUID,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    trx = session.get(RecurringTransaction, trx_id)
    if not trx or not trx.is_active or trx.user_id != current_user.id:
        raise HTTPException(404, "Recurring transaction not found")
    if trx.status != RecurringTransactionStatus.PAUSED:
        raise HTTPException(400, "Recurring transaction is not paused")

    trx.status = RecurringTransactionStatus.ACTIVE
    trx.updated_at = datetime.now()
    session.add(trx)
    session.commit()
    session.refresh(trx)
    return trx


class PendingDecision(SQLModel):
    due_date: date
    skip: bool = False


@router.post("/{trx_id}/resolve-pending", response_model=RecurringTransactionRead)
def resolve_pending_recurring(
    trx_id: UUID,
    decision: PendingDecision,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    trx = session.exec(select(RecurringTransaction).where(
        RecurringTransaction.id == trx_id,
        RecurringTransaction.user_id == current_user.id,
        RecurringTransaction.is_active == True,
    ).with_for_update()).first()
    if not trx:
        raise HTTPException(404, "Recurring transaction not found")
    if (trx.status != RecurringTransactionStatus.ACTIVE or trx.auto_execute
            or trx.next_execution > date.today()):
        raise HTTPException(400, "Recurring transaction is not awaiting confirmation")
    if trx.next_execution != decision.due_date:
        raise HTTPException(409, "Pending date has already changed")
    if decision.skip:
        trx.next_execution = _advance_date(trx.next_execution, trx.frequency)
        session.add(trx)
    else:
        movement = execute_one(trx, session)
        notify_transaction(session, movement, NotificationType.TRANSACTION_CREATED, "Movimiento creado")
    session.commit()
    session.refresh(trx)
    return trx


@router.post("/{trx_id}/execute", response_model=RecurringTransactionRead)
@log_action(action=LogAction.CREATE, table="transactions")
def execute_recurring_now(
    trx_id: UUID,
    wallet_id: Optional[UUID] = None,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Ejecuta manualmente una recurrencia (sin importar next_execution).
    Util tanto para Auto_Execute=False (el usuario confirma a mano) como
    para forzar una ejecucion fuera de calendario."""
    trx = session.get(RecurringTransaction, trx_id)
    if not trx or not trx.is_active or trx.user_id != current_user.id:
        raise HTTPException(404, "Recurring transaction not found")
    if trx.status != RecurringTransactionStatus.ACTIVE:
        raise HTTPException(400, "Recurring transaction is not active")

    if wallet_id:
        wallet = session.get(Wallet, wallet_id)
        if not wallet or not wallet.is_active or wallet.user_id != current_user.id:
            raise HTTPException(404, "Wallet not found")

    movement = execute_one(trx, session, wallet_id)
    notify_transaction(session, movement, NotificationType.TRANSACTION_CREATED, "Movimiento creado")
    session.commit()
    session.refresh(trx)
    return trx


@system_router.post("/execute-pending", status_code=200)
@log_action(action=LogAction.CREATE, table="transactions", detail_fn=_execute_pending_detail)
def execute_pending(
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Ejecuta las recurrencias automáticas vencidas del usuario autenticado."""
    today = date.today()
    created_count, errors = execute_due_recurring(current_user.id, session, today)

    # Las recurrentes con auto_execute=False vencidas no se ejecutan solas: se
    # avisa que esperan confirmacion. dedupe evita re-notificar en cada login.
    awaiting = session.exec(
        select(RecurringTransaction).where(
            RecurringTransaction.user_id == current_user.id,
            RecurringTransaction.is_active == True,
            RecurringTransaction.status == RecurringTransactionStatus.ACTIVE,
            RecurringTransaction.auto_execute == False,
            RecurringTransaction.next_execution <= today,
        )
    ).all()
    for trx in awaiting:
        create_notification(
            session,
            user_id=current_user.id,
            type=NotificationType.RECURRING_PENDING,
            title="Recurrente esperando confirmación",
            message=f'"{trx.name}" venció y espera tu confirmación.',
            entity_type="recurring_transaction",
            entity_id=trx.id,
            dedupe=True,
        )

    # En el login también se cierran las metas cuyo periodo terminó.
    flag_expired_goals(current_user.id, session, today=today)

    return {
        "message": f"Executed {created_count} pending recurring transactions",
        "executed": created_count,
        "errors": errors if errors else None,
    }


@router.get("/pending-confirmation/list", response_model=List[RecurringTransactionRead])
def list_pending_confirmation(
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Recurrencias con Auto_Execute=False cuya next_execution ya llego,
    esperando que el usuario las confirme manualmente."""
    today = date.today()
    return session.exec(
        select(RecurringTransaction).where(
            RecurringTransaction.user_id == current_user.id,
            RecurringTransaction.is_active == True,
            RecurringTransaction.status == RecurringTransactionStatus.ACTIVE,
            RecurringTransaction.auto_execute == False,
            RecurringTransaction.next_execution <= today,
        )
    ).all()
