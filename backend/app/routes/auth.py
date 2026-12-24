from typing import Annotated, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from fastapi.responses import JSONResponse
from fastapi.security import OAuth2PasswordRequestForm
from sqlmodel import Session, select
from pydantic import BaseModel, StringConstraints

from app.core.config import settings
from app.core.rate_limits import Tier, public_rate_limit
from app.db.db import get_session
from app.models.users import User
from app.utils.password import verify_password
from app.utils.rate_limit import RateLimiter
from app.auth.jwt import (
    create_access_token,
    create_refresh_token,
    get_valid_refresh_token,
    revoke_refresh_token,
    revoke_all_user_tokens,
)
from app.auth.dependencies import get_current_user
from app.utils.logs_decorator import log_action
from app.models.logs import LogAction, LogLevel
from app.models.notifications import NotificationType
from app.services.account_recovery import InvalidRecoveryToken, redeem_recovery_link
from app.services.notifications import create_notification
from app.services.captcha import captcha_active, verify_captcha
from app.services.security_events import client_ip, record_security_event

router = APIRouter(prefix="/auth", tags=["Auth"])

# Limiter compartido para el login (estado en memoria del proceso). Se expone a
# nivel de modulo para poder inspeccionarlo/limpiarlo desde los tests.
login_rate_limiter = RateLimiter(
    max_attempts=settings.LOGIN_MAX_ATTEMPTS,
    lockout_ladder=settings.LOGIN_LOCKOUT_LADDER_SECONDS,
    strike_decay_seconds=settings.LOGIN_STRIKE_DECAY_SECONDS,
)


def _login_key(username: str) -> str:
    """Clave del rate limiter: la CUENTA, no la IP.

    Detras de un proxy `request.client.host` es la IP del proxy, identica para
    todos los usuarios, asi que limitar por IP bloqueaba el login de todo el
    mundo cuando una sola persona fallaba 5 veces.

    Se normaliza (trim + minusculas) para que variar mayusculas no sirva de
    evasion, y se prefija para que la clave sea inequivoca.
    """
    return f"user:{username.strip().lower()}"


def _login_needs_captcha(limiter_key: str) -> bool:
    """El captcha en el login es ESCALADO, no permanente: solo aparece tras
    CAPTCHA_LOGIN_FAILURE_THRESHOLD fallos sobre esa cuenta.

    El backoff por cuenta ya cubre la fuerza bruta clasica. Lo que no cubre es
    el credential stuffing distribuido (muchas cuentas, dos o tres intentos en
    cada una), que nunca llega a disparar un bloqueo; ahi entra el captcha. Y
    quien se equivoca una vez al teclear no tiene que resolver nada.
    """
    if not captcha_active():
        return False
    return login_rate_limiter.failure_count(limiter_key) >= settings.CAPTCHA_LOGIN_FAILURE_THRESHOLD


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class RefreshRequest(BaseModel):
    refresh_token: str


class RedeemRecoveryRequest(BaseModel):
    token: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{43}$")]
    new_password: str


class LogoutRequest(BaseModel):
    refresh_token: str


@router.post("/login", response_model=TokenResponse)
def login(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    session: Session = Depends(get_session),
    captcha_token: Optional[str] = Header(None, alias="X-Captcha-Token"),
):
    """
    Login con username (mail) y password. Usa el formulario estandar de
    OAuth2 (form-data, no JSON) para ser compatible con el boton
    "Authorize" de Swagger /docs.

    Protegido con rate limiting POR CUENTA: tras varios fallos seguidos sobre
    el mismo correo se bloquean nuevos intentos con 429, con espera progresiva
    (ver `app/utils/rate_limit.py`). Otras cuentas no se ven afectadas.

    **Cabecera opcional `X-Captcha-Token`**: token de Cloudflare Turnstile. Va
    en cabecera y no en el cuerpo porque el cuerpo es un OAuth2PasswordRequestForm
    y anadirle un campo obligaria a una dependencia de formulario a medida (y a
    romper el boton Authorize de Swagger). Solo se exige tras
    CAPTCHA_LOGIN_FAILURE_THRESHOLD fallos sobre esa cuenta; cuando toca, la
    respuesta 401 anterior trae `captcha_required: true` para que el frontend
    sepa montar el widget.
    """
    limiter_key = _login_key(form_data.username)

    retry_after = login_rate_limiter.retry_after(limiter_key)
    if retry_after is not None:
        record_security_event(
            session,
            action=LogAction.LOGIN,
            detail=f"Login bloqueado por backoff para {form_data.username.strip().lower()!r}",
            request=request,
        )
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many login attempts. Please try again later.",
            # +1 para redondear hacia arriba y no sugerir reintentar demasiado pronto.
            headers={"Retry-After": str(int(retry_after) + 1)},
        )

    if _login_needs_captcha(limiter_key):
        # fail_open=True: si Cloudflare no responde, se deja pasar. Dejar a la
        # gente fuera de su propio dinero por la caida de un tercero es peor
        # que el riesgo que cubre el captcha, que ademas aqui es una segunda
        # capa sobre un backoff que sigue activo.
        verify_captcha(
            captcha_token,
            client_ip(request),
            fail_open=True,
            session=session,
            request=request,
        )

    user = session.exec(select(User).where(User.mail == form_data.username).with_for_update()).first()

    if not user or not user.is_active or not verify_password(form_data.password, user.password):
        # Cuenta el intento fallido (credenciales malas, cuenta inactiva y
        # tambien correos inexistentes: si estos no contaran, recibir 401 en
        # lugar de 429 revelaria que correos estan registrados).
        login_rate_limiter.register_failure(limiter_key)
        record_security_event(
            session,
            action=LogAction.LOGIN,
            detail=f"Login fallido para {form_data.username.strip().lower()!r}",
            user_id=user.id if user else None,
            request=request,
        )
        # Se devuelve una JSONResponse en vez de un raise para poder anadir
        # `captcha_required` en la RAIZ del cuerpo: con HTTPException el detalle
        # queda anidado bajo "detail" y el frontend tendria que adivinar la
        # forma. Se prefirio esto a un endpoint /auth/login-challenge nuevo,
        # que ademas tendria que responder identico para correos inexistentes
        # para no filtrar que cuentas existen.
        #
        # El commit del evento va ANTES del return por el mismo motivo por el
        # que iria antes de un raise: cualquier rollback posterior se llevaria
        # el log por delante.
        return JSONResponse(
            status_code=status.HTTP_401_UNAUTHORIZED,
            content={
                "detail": "Incorrect email or password",
                "captcha_required": _login_needs_captcha(limiter_key),
            },
        )

    # Login correcto: limpia el historial de fallos de esa cuenta.
    login_rate_limiter.reset(limiter_key)

    access_token = create_access_token(user.id, user.recovery_version)
    refresh_token = create_refresh_token(user.id, session, commit=False)

    from app.models.logs import Log
    session.add(Log(
        user_id=user.id,
        action=LogAction.LOGIN,
        level=LogLevel.INFO,
        table="users",
        detail=f"Desde {client_ip(request) or 'origen desconocido'}",
    ))
    session.commit()

    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


@router.post("/refresh", response_model=TokenResponse)
def refresh_access_token(
    body: RefreshRequest,
    session: Session = Depends(get_session),
):
    """
    Recibe un refresh token valido y entrega un access token nuevo
    (y un refresh token nuevo, rotando el anterior por seguridad).
    """
    db_token = get_valid_refresh_token(body.refresh_token, session)
    if not db_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token",
        )

    # Una cuenta desactivada no puede seguir renovando su sesion. Sin esto, el
    # refresh solo miraba la fila del token: un usuario dado de baja seguia
    # obteniendo access tokens validos hasta 30 dias, y como get_current_user
    # si rechaza a los inactivos, el frontend se quedaba en un limbo (401 en
    # todo, refresh OK, sin redirigir nunca a login).
    # Se revoca toda la familia para que no siga rotando en cada peticion, y se
    # devuelve el mismo detalle generico: distinguirlo filtraria que la cuenta
    # existe pero esta suspendida.
    user = session.get(User, db_token.user_id, with_for_update=True)
    # Recuperación y rotación comparten el bloqueo del usuario. Volvemos a
    # comprobar el refresh tras esperar por si entretanto se revocó.
    db_token = get_valid_refresh_token(body.refresh_token, session)
    if db_token is None or user is None or not user.is_active:
        if db_token is not None:
            revoke_all_user_tokens(db_token.user_id, session)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token",
        )

    # Rotacion: el refresh token usado se revoca y se emite uno nuevo.
    # Esto limita el dano si un refresh token es interceptado.
    db_token.revoked = True
    session.add(db_token)
    new_access_token = create_access_token(user.id, user.recovery_version)
    new_refresh_token = create_refresh_token(user.id, session)

    return TokenResponse(access_token=new_access_token, refresh_token=new_refresh_token)


@router.post("/recover-account", dependencies=[Depends(public_rate_limit(Tier.EMAIL_VERIFICATION))])
def recover_account(
    request: Request,
    body: RedeemRecoveryRequest,
    session: Session = Depends(get_session),
):
    try:
        user = redeem_recovery_link(session, body.token, body.new_password)
    except InvalidRecoveryToken:
        raise HTTPException(status_code=400, detail="Invalid or expired recovery link") from None
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None

    limiter_key = _login_key(user.mail)
    record_security_event(
        session,
        action=LogAction.UPDATE,
        detail="Contraseña restablecida mediante un enlace de recuperación",
        user_id=user.id,
        request=request,
        commit=False,
    )
    create_notification(
        session,
        user_id=user.id,
        type=NotificationType.SECURITY_PASSWORD_CHANGED,
        title="Tu contraseña fue restablecida",
        message="Se usó un enlace de recuperación y se cerraron tus sesiones. Si no fuiste tú, contacta con soporte.",
        entity_type="user",
        entity_id=user.id,
        commit=False,
    )
    session.commit()
    login_rate_limiter.reset(limiter_key)
    return {"message": "Password updated successfully"}


@router.post("/logout", status_code=status.HTTP_200_OK)
def logout(
    body: LogoutRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Revoca el refresh token entregado (cierra esa sesion especifica)."""
    revoke_refresh_token(body.refresh_token, session)

    from app.models.logs import Log
    session.add(Log(
        user_id=current_user.id,
        action=LogAction.LOGOUT,
        level=LogLevel.INFO,
        table="users",
        detail=current_user.mail,
    ))
    session.commit()

    return {"message": "Logged out successfully"}
