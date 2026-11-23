"""Cuotas de peticiones por usuario, expuestas como dependencias de FastAPI.

Por que dependencia y no middleware: un middleware no sabe que ruta se va a
ejecutar (tendria que duplicar el enrutado para mapear metodo+path -> tier) ni
tiene acceso al usuario autenticado. Una dependencia recibe `current_user`
gratis, se declara a nivel de router (`APIRouter(dependencies=[...])`) cubriendo
todos sus endpoints de una linea, y se puede reforzar endpoint por endpoint.

Clave del diseno: la dependencia **es consciente del metodo** y no consume nada
en GET/HEAD/OPTIONS. Eso es lo que permite ponerla a nivel de router sin tocar
las lecturas — importante, porque `transactionsStore` y `recurringStore` del
frontend paginan en lotes de 500 y disparan rafagas de GET en cada bootstrap.
La unica excepcion es el export, que declara `count_safe_methods=True` a mano.

El estado vive en memoria del proceso; ver la limitacion documentada en
`app/utils/quota.py`.
"""
from enum import Enum
from typing import Callable, Optional
from uuid import UUID

from fastapi import Depends, HTTPException, Request, status
from sqlmodel import Session

from app.auth.dependencies import get_current_user
from app.core.config import settings
from app.db.db import get_session
from app.models.logs import LogAction
from app.models.users import User
from app.services.security_events import client_ip, record_security_event
from app.utils.quota import QuotaLimiter

# Metodos que no modifican nada: no consumen cuota salvo que el endpoint lo
# pida explicitamente.
_SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})

# `LogAction` es un ENUM nativo de Postgres: anadirle un valor "RATE_LIMIT"
# costaria una migracion de tipo (irreversible con ALTER TYPE, ver el gotcha de
# NotificationType). Se reutiliza el verbo que corresponde al metodo HTTP, que
# ademas describe mejor que se estaba intentando hacer.
_ACTION_BY_METHOD = {
    "POST": LogAction.CREATE,
    "PUT": LogAction.UPDATE,
    "PATCH": LogAction.UPDATE,
    "DELETE": LogAction.DELETE,
}


class Tier(str, Enum):
    WRITE = "write"          # CRUD de dominio (categorias, wallets, metas...)
    SENSITIVE = "sensitive"  # contrasena, baja de cuenta, acciones de admin
    EXPORT = "export"        # exfiltracion masiva: devuelve todo el historial
    SYSTEM = "system"        # execute-pending y similares, disparados por la app
    PUBLIC = "public"        # sin autenticar: registro
    EMAIL_VERIFICATION = "email_verification"


_LIMITERS: dict[Tier, QuotaLimiter] = {
    Tier.WRITE: QuotaLimiter(settings.RATE_LIMIT_WRITE),
    Tier.SENSITIVE: QuotaLimiter(settings.RATE_LIMIT_SENSITIVE),
    Tier.EXPORT: QuotaLimiter(settings.RATE_LIMIT_EXPORT),
    Tier.SYSTEM: QuotaLimiter(settings.RATE_LIMIT_SYSTEM),
    Tier.PUBLIC: QuotaLimiter(settings.RATE_LIMIT_PUBLIC_REGISTER),
    Tier.EMAIL_VERIFICATION: QuotaLimiter(settings.RATE_LIMIT_EMAIL_VERIFICATION),
}


def reset_all() -> None:
    """Vacia todos los limitadores. Para los tests (ver ci/conftest.py)."""
    for limiter in _LIMITERS.values():
        limiter.clear()


def _raise_429(
    retry_after: float,
    tier: Tier,
    request: Request,
    session: Session,
    user_id: Optional[UUID] = None,
) -> None:
    """Contrato identico al del login (429 + `Retry-After` en segundos), que es
    justo lo que el frontend ya sabe leer."""
    seconds = int(retry_after) + 1  # +1 para redondear hacia arriba
    record_security_event(
        session,
        action=_ACTION_BY_METHOD.get(request.method, LogAction.READ),
        detail=(
            f"Cuota agotada ({tier.value}): {request.method} {request.url.path}. "
            f"Retry-After={seconds}s"
        ),
        user_id=user_id,
        request=request,
    )
    raise HTTPException(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        detail="Too many requests. Please slow down and try again later.",
        headers={"Retry-After": str(seconds)},
    )


def rate_limit(tier: Tier, *, count_safe_methods: bool = False) -> Callable:
    """Dependencia autenticada, con la cuota keyeada por `user_id`.

    Cuando un endpoint declara su propio tier y ademas hereda el del router, se
    consumen DOS buckets independientes. Es intencional: manda el mas estricto
    de los dos (p. ej. el export gasta un hueco de EXPORT, y el cambio de
    contrasena gasta uno de SENSITIVE ademas del WRITE del router de usuarios).

    `settings.RATE_LIMIT_ENABLED` se consulta aqui dentro y no al importar, para
    que los tests puedan encenderlo y apagarlo con monkeypatch.
    """
    def dependency(
        request: Request,
        session: Session = Depends(get_session),
        current_user: User = Depends(get_current_user),
    ) -> None:
        if not settings.RATE_LIMIT_ENABLED:
            return
        if not count_safe_methods and request.method in _SAFE_METHODS:
            return

        retry_after = _LIMITERS[tier].consume(f"{tier.value}:user:{current_user.id}")
        if retry_after is not None:
            _raise_429(retry_after, tier, request, session, user_id=current_user.id)

    return dependency


def public_rate_limit(tier: Tier = Tier.PUBLIC, *, count_safe_methods: bool = False) -> Callable:
    """Variante SIN autenticacion, keyeada por IP.

    Para registro y verificación de correo sin sesión.
    La IP es best-effort y falsificable (ver `client_ip`), asi que esto frena
    scripts y accidentes, no a alguien decidido — de ahi que el registro lleve
    ademas captcha. Efecto colateral asumido: varias personas tras el mismo NAT
    comparten cuota; con 3 registros por hora es improbable pero posible.
    """
    def dependency(
        request: Request,
        session: Session = Depends(get_session),
    ) -> None:
        if not settings.RATE_LIMIT_ENABLED:
            return
        if not count_safe_methods and request.method in _SAFE_METHODS:
            return

        ip = client_ip(request) or "unknown"
        retry_after = _LIMITERS[tier].consume(f"{tier.value}:ip:{ip}")
        if retry_after is not None:
            _raise_429(retry_after, tier, request, session)

    return dependency
