import re
from datetime import datetime
from uuid import UUID
from typing import Annotated, List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Request, status
from pydantic import BaseModel, StringConstraints, field_validator
from sqlmodel import Session, select

from app.db.db import get_session
from app.models.users import User, UserUpdate, UserRead
from app.models.logs import LogAction, LogLevel
from app.utils.password import hash_password, verify_password, validate_password_strength
from app.auth.dependencies import get_current_user
from app.auth.dependencies_admin import get_current_admin
from app.auth.jwt import revoke_all_user_tokens
from app.utils.logs_decorator import log_action
from app.services.email_delivery import email_delivery_configured
from app.services.email_verification import (
    InvalidVerificationToken,
    confirm_registration,
    prepare_registration,
    request_verification,
)
from app.core.rate_limits import Tier, public_rate_limit, rate_limit
from app.models.notifications import NotificationType
from app.services.captcha import verify_captcha
from app.services.notifications import create_notification
from app.services.security_events import client_ip, record_security_event

# Cuota de escritura para TODO el router. La dependencia ignora GET/HEAD/OPTIONS
# (ver core/rate_limits.py), asi que declararla aqui no toca ninguna lectura.
router = APIRouter(prefix="/users", tags=["Users"], dependencies=[Depends(rate_limit(Tier.WRITE))])

# Las rutas públicas usan cuota por IP y se incluyen antes del router autenticado.
public_router = APIRouter(
    prefix="/users",
    tags=["Users"],
    dependencies=[Depends(public_rate_limit(Tier.PUBLIC))],
)
email_verification_router = APIRouter(
    prefix="/users",
    tags=["Users"],
    dependencies=[Depends(public_rate_limit(Tier.EMAIL_VERIFICATION))],
)

_MAIL_PATTERN = re.compile(
    r"[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+)*"
    r"@(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+"
    r"[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?"
)


class RegistrationEmailRequest(BaseModel):
    mail: Annotated[str, StringConstraints(strip_whitespace=True, max_length=150)]

    @field_validator("mail")
    @classmethod
    def validate_mail(cls, mail: str) -> str:
        if not _MAIL_PATTERN.fullmatch(mail) or len(mail.split("@", 1)[0]) > 64:
            raise ValueError("Invalid email address")
        return mail


class ConfirmRegistrationRequest(BaseModel):
    token: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{43}$")]
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]
    password: str


def require_registration_captcha(
    request: Request,
    session: Session = Depends(get_session),
    captcha_token: Optional[str] = Header(None, alias="X-Captcha-Token"),
) -> None:
    verify_captcha(
        captcha_token,
        client_ip(request),
        fail_open=False,
        session=session,
        request=request,
    )


def require_email_delivery() -> None:
    if not email_delivery_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Verification email delivery is unavailable",
        )


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


class AdminResetPasswordRequest(BaseModel):
    new_password: str
    # Step-up: la contrasena del PROPIO admin que ejecuta la accion. Poder
    # fijar la contrasena de cualquier usuario con solo un access token robado
    # era demasiado barato para lo que permite hacer.
    current_password: str


class DeactivateAccountRequest(BaseModel):
    """Step-up para dar de baja la cuenta.

    Antes este endpoint no pedia nada: con una sesion secuestrada bastaba un
    DELETE para tumbar la cuenta. Un captcha aqui no serviria de nada (quien ya
    tiene la sesion tambien lo resolveria); lo que corta el ataque es volver a
    pedir la contrasena, que el atacante no tiene.
    """
    current_password: str


# Estas rutas devuelven un dict de mensaje (no la entidad), asi que el
# detalle del log se describe explicitamente en vez de sacarlo de .name.
def _own_password_detail(result, kwargs):
    return "Contraseña de la cuenta"


def _reset_password_detail(result, kwargs):
    session = kwargs.get("session")
    user_id = kwargs.get("user_id")
    if session is None or user_id is None:
        return None
    user = session.get(User, user_id)
    return f'Contraseña de "{user.name}"' if user else None


@public_router.post(
    "/register",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(require_registration_captcha), Depends(require_email_delivery)],
)
def register_user(
    body: RegistrationEmailRequest,
    background_tasks: BackgroundTasks,
    session: Session = Depends(get_session),
):
    """Solicita un enlace para completar el alta."""
    prepare_registration(body.mail, session)
    background_tasks.add_task(request_verification, body.mail)
    return {"message": "If eligible, a verification email will be sent."}


@email_verification_router.post(
    "/resend-verification",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(require_registration_captcha), Depends(require_email_delivery)],
)
def resend_verification(body: RegistrationEmailRequest, background_tasks: BackgroundTasks):
    background_tasks.add_task(request_verification, body.mail)
    return {"message": "If eligible, a verification email will be sent."}


@email_verification_router.post(
    "/verify-email", response_model=UserRead, status_code=status.HTTP_201_CREATED,
)
def verify_email(body: ConfirmRegistrationRequest, session: Session = Depends(get_session)):
    try:
        return confirm_registration(body.token, body.name, body.password, session)
    except InvalidVerificationToken:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired verification link")
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


@router.get("/me", response_model=UserRead)
def get_my_profile(
    current_user: User = Depends(get_current_user),
):
    """Devuelve el perfil del usuario autenticado. No existe un GET /users/
    que liste todos los usuarios: cada usuario solo puede ver lo suyo."""
    return current_user


@router.patch("/me", response_model=UserRead)
@log_action(action=LogAction.UPDATE, table="users")
def update_my_profile(
    user_data: UserUpdate,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    update_data = user_data.model_dump(exclude_unset=True)

    # El password NO se cambia por aca: requiere verificar el actual, para
    # eso esta el endpoint dedicado POST /users/me/change-password.
    update_data.pop("password", None)

    # is_active no se puede auto-desactivar via update; para eso esta
    # el endpoint DELETE (soft delete) explicito.
    update_data.pop("is_active", None)

    for key, value in update_data.items():
        setattr(current_user, key, value)

    current_user.updated_at = datetime.now()
    session.add(current_user)
    session.commit()
    session.refresh(current_user)
    return current_user


@router.post("/me/change-password", status_code=status.HTTP_200_OK, dependencies=[Depends(rate_limit(Tier.SENSITIVE))])
@log_action(action=LogAction.UPDATE, table="users", detail_fn=_own_password_detail)
def change_my_password(
    request: Request,
    body: ChangePasswordRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Cambia el password del usuario autenticado. Exige el password actual
    y verifica que coincida antes de aplicar el nuevo (step-up: ya lo hacia,
    por eso aqui no se anade captcha)."""
    if not verify_password(body.current_password, current_user.password):
        record_security_event(
            session,
            action=LogAction.UPDATE,
            detail="Cambio de contrasena rechazado: contrasena actual incorrecta",
            user_id=current_user.id,
            request=request,
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )

    try:
        validate_password_strength(body.new_password, context=(current_user.name, current_user.mail))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    current_user.password = hash_password(body.new_password)
    current_user.updated_at = datetime.now()
    session.add(current_user)
    session.commit()

    # Cambiar la contrasena cierra TODAS las sesiones, incluida la actual: el
    # caso de uso real es "creo que alguien entro a mi cuenta", y dejar vivos
    # los refresh tokens ya emitidos no echaria al intruso. El frontend hace
    # logout y redirige a /login tras el 200 (ver pages/Settings.tsx), asi que
    # el usuario no se queda con una sesion que empieza a fallar sola.
    revoke_all_user_tokens(current_user.id, session)

    record_security_event(
        session,
        action=LogAction.UPDATE,
        detail="Contrasena cambiada por el propio usuario",
        user_id=current_user.id,
        request=request,
        commit=False,
    )
    create_notification(
        session,
        user_id=current_user.id,
        type=NotificationType.SECURITY_PASSWORD_CHANGED,
        title="Tu contraseña cambió",
        message="Se cambió la contraseña de tu cuenta y se cerraron todas las sesiones. Si no fuiste tú, restablécela cuanto antes.",
        entity_type="user",
        entity_id=current_user.id,
    )
    return {"message": "Password updated successfully"}


@router.post("/me/logout-all", status_code=status.HTTP_200_OK)
@log_action(action=LogAction.LOGOUT, table="users")
def logout_all_my_sessions(
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Revoca todos los refresh tokens del usuario autenticado, cerrando
    la sesion en cualquier otro dispositivo/navegador. El access token
    de la sesion actual sigue siendo valido hasta que expire por si solo
    (es stateless), pero ya no podra renovarse via refresh."""
    revoke_all_user_tokens(current_user.id, session, commit=False)
    create_notification(
        session, user_id=current_user.id, type=NotificationType.SECURITY_SESSIONS_CLOSED,
        title="Se cerraron tus sesiones",
        message="Se solicitó cerrar todas las sesiones de tu cuenta. Si no fuiste tú, cambia tu contraseña.",
        entity_type="user", entity_id=current_user.id, commit=False,
    )
    session.commit()
    return {"message": "Logged out from all devices"}


@router.delete("/me", status_code=status.HTTP_200_OK, dependencies=[Depends(rate_limit(Tier.SENSITIVE))])
@log_action(action=LogAction.DELETE, level=LogLevel.WARNING, table="users")
def deactivate_my_account(
    request: Request,
    body: DeactivateAccountRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Soft delete: el usuario desactiva su propia cuenta.

    Exige la contrasena actual en el cuerpo (step-up). Es una peticion DELETE
    con body, que es legal aunque poco habitual; la alternativa (moverlo a POST)
    romperia la ruta publica sin ganar nada.
    """
    if not verify_password(body.current_password, current_user.password):
        record_security_event(
            session,
            action=LogAction.DELETE,
            detail="Baja de cuenta rechazada: contrasena incorrecta",
            user_id=current_user.id,
            request=request,
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )

    current_user.is_active = False
    current_user.updated_at = datetime.now()
    session.add(current_user)
    session.commit()
    # Dar de baja la cuenta tiene que cerrar sus sesiones. /auth/refresh ya
    # rechaza a los inactivos, pero revocar aqui evita dejar tokens canjeables
    # colgando si la cuenta se reactiva mas tarde.
    revoke_all_user_tokens(current_user.id, session)
    record_security_event(
        session,
        action=LogAction.DELETE,
        detail="Cuenta desactivada por su propio titular",
        user_id=current_user.id,
        request=request,
    )
    return {"message": "Account deactivated successfully", "name": current_user.name}


# =========================================================
# ENDPOINTS DE ADMIN
# Los que escriben llevan ademas el tier SENSITIVE: consumen su propio
# bucket (5 cada 5 min) ademas del WRITE del router. Manda el mas estricto.
# Requieren is_admin=True (ver app/auth/dependencies_admin.py).
# No hay forma de auto-otorgarse este rol desde la API: se hace
# unicamente via app/scripts/seed_admin.py.
# =========================================================

@router.get("/", response_model=List[UserRead])
def list_all_users(
    session: Session = Depends(get_session),
    current_admin: User = Depends(get_current_admin),
    skip: int = 0,
    limit: int = 100,
    include_inactive: bool = False,
):
    query = select(User)
    if not include_inactive:
        query = query.where(User.is_active == True)
    return session.exec(query.offset(skip).limit(limit)).all()


@router.get("/{user_id}", response_model=UserRead)
def get_user_by_id_admin(
    user_id: UUID,
    session: Session = Depends(get_session),
    current_admin: User = Depends(get_current_admin),
):
    user = session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.delete("/{user_id}/deactivate", status_code=status.HTTP_200_OK, dependencies=[Depends(rate_limit(Tier.SENSITIVE))])
@log_action(action=LogAction.DELETE, level=LogLevel.WARNING, table="users")
def deactivate_user_admin(
    request: Request,
    user_id: UUID,
    session: Session = Depends(get_session),
    current_admin: User = Depends(get_current_admin),
):
    """Soft delete de la cuenta de cualquier usuario, ejecutado por un admin."""
    user = session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.is_admin:
        raise HTTPException(status_code=400, detail="Cannot deactivate another admin via this endpoint")

    user.is_active = False
    user.updated_at = datetime.now()
    session.add(user)
    session.commit()
    # Igual que en la baja propia: sin esto el usuario suspendido conservaba
    # refresh tokens canjeables.
    revoke_all_user_tokens(user.id, session)
    record_security_event(
        session,
        action=LogAction.DELETE,
        detail=f'Cuenta de "{user.name}" ({user.mail}) desactivada por el admin {current_admin.mail}',
        user_id=current_admin.id,
        request=request,
        commit=False,
    )
    create_notification(
        session,
        user_id=user.id,
        type=NotificationType.SECURITY_ACCOUNT_DEACTIVATED,
        title="Tu cuenta fue desactivada",
        message="Un administrador desactivó tu cuenta y cerró tus sesiones. Contacta con soporte si crees que es un error.",
        entity_type="user",
        entity_id=user.id,
    )
    return {"message": "User deactivated successfully", "user_id": str(user_id), "name": user.name}


@router.post("/{user_id}/reactivate", status_code=status.HTTP_200_OK, dependencies=[Depends(rate_limit(Tier.SENSITIVE))])
@log_action(action=LogAction.UPDATE, table="users")
def reactivate_user_admin(
    user_id: UUID,
    session: Session = Depends(get_session),
    current_admin: User = Depends(get_current_admin),
):
    """Reactiva (is_active=True) una cuenta previamente desactivada.
    Contraparte de DELETE /{user_id}/deactivate."""
    user = session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    was_inactive = not user.is_active
    user.is_active = True
    user.updated_at = datetime.now()
    session.add(user)
    if was_inactive:
        create_notification(
            session, user_id=user.id, type=NotificationType.SECURITY_ACCOUNT_REACTIVATED,
            title="Tu cuenta fue reactivada",
            message="Un administrador reactivó tu cuenta. Si no lo esperabas, contacta con soporte.",
            entity_type="user", entity_id=user.id, commit=False,
        )
    session.commit()
    return {"message": "User reactivated successfully", "user_id": str(user_id), "name": user.name}


@router.post("/{user_id}/reset-password", status_code=status.HTTP_200_OK, dependencies=[Depends(rate_limit(Tier.SENSITIVE))])
@log_action(action=LogAction.UPDATE, level=LogLevel.WARNING, table="users", detail_fn=_reset_password_detail)
def reset_user_password_admin(
    request: Request,
    user_id: UUID,
    body: AdminResetPasswordRequest,
    session: Session = Depends(get_session),
    current_admin: User = Depends(get_current_admin),
):
    """Un admin fija una nueva contrasena para un usuario sin conocer la
    anterior (a diferencia de POST /users/me/change-password). Revoca
    todos los refresh tokens del usuario para forzar re-login en todos
    sus dispositivos. No permite tocar la contrasena de OTRO admin.

    Exige la contrasena del PROPIO admin (step-up): sin esto, un access token
    de admin robado permitia apoderarse de cualquier cuenta del sistema con una
    sola peticion."""
    if not verify_password(body.current_password, current_admin.password):
        record_security_event(
            session,
            action=LogAction.UPDATE,
            detail=f"Reset de contrasena rechazado: contrasena de admin incorrecta ({current_admin.mail})",
            user_id=current_admin.id,
            request=request,
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )

    user = session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.is_admin and user.id != current_admin.id:
        raise HTTPException(status_code=400, detail="Cannot reset another admin's password")
    try:
        validate_password_strength(body.new_password, context=(user.name, user.mail))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    user.password = hash_password(body.new_password)
    user.updated_at = datetime.now()
    session.add(user)
    # revoke_all_user_tokens hace su propio commit, persistiendo tambien
    # el cambio de password pendiente en la misma transaccion.
    revoke_all_user_tokens(user.id, session)
    record_security_event(
        session,
        action=LogAction.UPDATE,
        detail=f'Contrasena de "{user.name}" ({user.mail}) restablecida por el admin {current_admin.mail}',
        user_id=current_admin.id,
        request=request,
        commit=False,
    )
    create_notification(
        session,
        user_id=user.id,
        type=NotificationType.SECURITY_ADMIN_PASSWORD_RESET,
        title="Un administrador restableció tu contraseña",
        message="Se fijó una contraseña nueva para tu cuenta y se cerraron tus sesiones. Si no lo pediste, contacta con soporte.",
        entity_type="user",
        entity_id=user.id,
    )
    return {"message": "Password reset successfully", "user_id": str(user_id)}


@router.delete("/{user_id}/hard", status_code=status.HTTP_200_OK, dependencies=[Depends(rate_limit(Tier.SENSITIVE))])
@log_action(action=LogAction.DELETE, level=LogLevel.ERROR, table="users")
def hard_delete_user_admin(
    request: Request,
    user_id: UUID,
    session: Session = Depends(get_session),
    current_admin: User = Depends(get_current_admin),
):
    """Borrado fisico e irreversible de un usuario y todos sus datos
    asociados. Se borra en cascada de forma explicita (en vez de
    depender de ON DELETE CASCADE en la BD) para que quede claro y
    controlado exactamente que se elimina. Usar con extremo cuidado."""
    user = session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.is_admin:
        raise HTTPException(status_code=400, detail="Cannot hard-delete another admin")

    from app.models.refresh_tokens import RefreshToken
    from app.models.logs import Log
    from app.models.transactions import Transaction
    from app.models.transactions_wallets import TransactionWallet
    from app.models.recurring_transactions import RecurringTransaction
    from app.models.wallet_rules import WalletRule
    from app.models.wallets import Wallet
    from app.models.categories import Category
    from app.models.goals import Goal
    from app.models.user_category_preferences import UserCategoryPreference

    # Orden importante: primero las tablas "hoja" que referencian a
    # transacciones/wallets, luego transacciones/wallets/reglas, y por
    # ultimo el usuario. Logs y refresh_tokens no dependen de nada mas.
    user_transaction_ids = [
        t.id for t in session.exec(
            select(Transaction).where(Transaction.user_id == user_id)
        ).all()
    ]
    if user_transaction_ids:
        for tw in session.exec(
            select(TransactionWallet).where(TransactionWallet.transaction_id.in_(user_transaction_ids))
        ).all():
            session.delete(tw)

    # Goal y UserCategoryPreference deben borrarse ANTES que Wallet/Category:
    # Goal referencia wallet_id/category_id y la preferencia referencia
    # category_id (incluso categorias globales), asi que dejarlas para el
    # final provocaria una violacion de FK.
    for model in (
        Transaction,
        RecurringTransaction,
        WalletRule,
        Goal,
        UserCategoryPreference,
        Wallet,
        Category,
    ):
        for row in session.exec(select(model).where(model.user_id == user_id)).all():
            session.delete(row)

    for token in session.exec(select(RefreshToken).where(RefreshToken.user_id == user_id)).all():
        session.delete(token)

    for log in session.exec(select(Log).where(Log.user_id == user_id)).all():
        session.delete(log)

    deleted_name = user.name
    deleted_mail = user.mail
    session.delete(user)
    session.commit()
    # Se registra DESPUES del commit: el bucle de arriba borra los logs del
    # usuario borrado, y este evento cuelga del admin, no de el.
    record_security_event(
        session,
        action=LogAction.DELETE,
        detail=f'Borrado fisico de "{deleted_name}" ({deleted_mail}) por el admin {current_admin.mail}',
        user_id=current_admin.id,
        request=request,
    )
    return {"message": "User permanently deleted", "user_id": str(user_id), "name": deleted_name}
