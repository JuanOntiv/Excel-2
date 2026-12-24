"""Registro de eventos de seguridad en la tabla `logs`.

`LogLevel.SECURITY` existia en el enum desde el principio y no lo escribia
nadie. Aqui se le da uso: login fallido, bloqueo por backoff, 403 de admin,
cambio/reseteo de contrasena, baja de cuenta, borrado fisico, captcha
rechazado y cualquier 429 de cuota.

Distinto del decorador `@log_action` (utils/logs_decorator.py), que registra la
accion de dominio de una ruta que ha ido BIEN. Estos eventos suelen ocurrir
cuando algo ha ido mal, incluso sin usuario autenticado, asi que llevan ademas
la IP y el user-agent de la peticion.

Ojo con el commit: varias llamadas ocurren justo antes de un
`raise HTTPException`. Si se deja el `add` sin confirmar, el rollback de la
excepcion se lleva el log por delante y el evento no queda registrado. Por eso
`commit=True` es el valor por defecto y hay que tener un motivo para cambiarlo.
"""
from typing import Optional
from uuid import UUID

from fastapi import Request
from sqlmodel import Session

from app.models.logs import Log, LogAction, LogLevel

# La columna es String(255); un user-agent puede ser mas largo.
_MAX_USER_AGENT = 255
_MAX_DETAIL = 500


def client_ip(request: Optional[Request]) -> Optional[str]:
    """IP del cliente, best-effort.

    Con uvicorn arrancado con `--proxy-headers` (ver docker/backend/Dockerfile)
    Starlette ya resuelve `request.client.host` desde X-Forwarded-For, asi que
    no hace falta parsear la cabecera a mano.

    NO es un dato de confianza: Render anade a X-Forwarded-For en vez de
    reemplazarlo, asi que el primer valor lo pone el cliente. Vale para
    auditoria y para frenar accidentes, no para decidir autorizacion.
    """
    if request is None or request.client is None:
        return None
    return request.client.host


def _user_agent(request: Optional[Request]) -> Optional[str]:
    if request is None:
        return None
    raw = request.headers.get("user-agent")
    return raw[:_MAX_USER_AGENT] if raw else None


def record_security_event(
    session: Session,
    *,
    action: LogAction,
    detail: str,
    user_id: Optional[UUID] = None,
    request: Optional[Request] = None,
    commit: bool = True,
) -> Log:
    """Escribe un `Log` con `level=SECURITY`. Ver la nota sobre `commit`."""
    entry = Log(
        user_id=user_id,
        action=action,
        level=LogLevel.SECURITY,
        table="security",
        detail=detail[:_MAX_DETAIL],
        ip=client_ip(request),
        user_agent=_user_agent(request),
    )
    session.add(entry)
    if commit:
        session.commit()
    return entry
