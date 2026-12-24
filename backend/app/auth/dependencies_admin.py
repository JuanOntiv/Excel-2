from fastapi import Depends, HTTPException, Request, status
from sqlmodel import Session

from app.db.db import get_session
from app.models.logs import LogAction
from app.models.users import User
from app.auth.dependencies import get_current_user
from app.services.security_events import record_security_event


def get_current_admin(
    request: Request,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
) -> User:
    """Dependencia para rutas exclusivas de administradores. Reutiliza
    get_current_user (token valido + cuenta activa) y ademas exige
    is_admin=True. No existe ningun endpoint que permita setear
    is_admin via la API: se gestiona solo por script de seed.

    Un 403 aqui significa que alguien con sesion valida esta llamando a una
    ruta de admin: o un bug del frontend, o alguien tanteando la API. Se
    registra como evento de seguridad con IP y user-agent. El commit va antes
    del raise; si no, el rollback de la excepcion se llevaria el log.

    `request` y `session` se anadieron a la firma solo para poder auditar esto;
    ninguna ruta las pasa a mano (las inyecta FastAPI)."""
    if not current_user.is_admin:
        record_security_event(
            session,
            action=LogAction.READ,
            detail=f"Acceso denegado a ruta de admin: {request.method} {request.url.path}",
            user_id=current_user.id,
            request=request,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )
    return current_user
