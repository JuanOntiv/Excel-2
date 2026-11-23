from typing import List, Optional
from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlmodel import Session, select

from app.db.db import get_session
from app.models.logs import Log, LogRead, LogAction, LogLevel
from app.models.users import User
from app.auth.dependencies import get_current_user
from app.auth.dependencies_admin import get_current_admin

router = APIRouter(prefix="/logs", tags=["Logs"])


# No hay POST publico: los logs se generan automaticamente via el
# decorador @log_action en el resto de las rutas. Un usuario solo
# puede consultar SU propio historial de acciones.


# Va ANTES de cualquier ruta dinamica. Hoy este router no tiene ninguna, pero
# la costumbre importa: Starlette resuelve por orden de registro, no por
# especificidad, y un `/{log_id}` anadido despues se tragaria /security.
@router.get("/security", response_model=List[LogRead])
def get_security_logs(
    session: Session = Depends(get_session),
    current_admin: User = Depends(get_current_admin),
    skip: int = 0,
    limit: int = 100,
    user_id: Optional[UUID] = None,
):
    """Eventos de seguridad de TODO el sistema (login fallido, bloqueos, 403 de
    admin, cambios de contrasena, bajas, captchas rechazados, cuotas agotadas).

    Solo admin: a diferencia de `GET /logs/`, que devuelve el historial propio
    de quien pregunta, aqui se ven eventos de otras cuentas — incluidos intentos
    fallidos sobre correos que no existen, que no tienen user_id."""
    query = select(Log).where(Log.level == LogLevel.SECURITY)
    if user_id:
        query = query.where(Log.user_id == user_id)

    query = query.order_by(Log.created_at.desc())
    return session.exec(query.offset(skip).limit(limit)).all()


@router.get("/", response_model=List[LogRead])
def get_my_logs(
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
    skip: int = 0,
    limit: int = 100,
    action: Optional[LogAction] = None,
    level: Optional[LogLevel] = None,
):
    query = select(Log).where(Log.user_id == current_user.id)
    if action:
        query = query.where(Log.action == action)
    if level:
        query = query.where(Log.level == level)

    query = query.order_by(Log.created_at.desc())
    return session.exec(query.offset(skip).limit(limit)).all()
