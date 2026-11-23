from datetime import datetime
from uuid import UUID
from typing import List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from pydantic import BaseModel
from sqlmodel import Session, select

from app.db.db import get_session
from app.models.users import User, UserCreate, UserUpdate, UserRead
from app.models.logs import LogAction, LogLevel
from app.utils.password import hash_password, verify_password, validate_password_strength
from app.auth.dependencies import get_current_user
from app.auth.dependencies_admin import get_current_admin
from app.auth.jwt import revoke_all_user_tokens
from app.utils.logs_decorator import log_action
from app.services.wallets import create_default_wallet
from app.core.rate_limits import Tier, public_rate_limit, rate_limit
from app.models.notifications import NotificationType
from app.services.captcha import verify_captcha
from app.services.notifications import create_notification
from app.services.security_events import client_ip, record_security_event

# Cuota de escritura para TODO el router. La dependencia ignora GET/HEAD/OPTIONS
# (ver core/rate_limits.py), asi que declararla aqui no toca ninguna lectura.
router = APIRouter(prefix="/users", tags=["Users"], dependencies=[Depends(rate_limit(Tier.WRITE))])

# El registro NO puede colgar del router de arriba: `rate_limit` depende de
# get_current_user, y esta es la unica ruta de /users sin sesion. Va en un
# router aparte con la cuota por IP. main.py lo incluye ANTES que `router`
# (gotcha #12: rutas estaticas por delante de las dinamicas).
public_router = APIRouter(
    prefix="/users",
    tags=["Users"],
    dependencies=[Depends(public_rate_limit(Tier.PUBLIC))],
)


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


class AdminResetPasswordRequest(BaseModel):
    new_password: str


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


@public_router.post("/register", response_model=UserRead, status_code=status.HTTP_201_CREATED)
@log_action(action=LogAction.CREATE, table="users")
def register_user(
    request: Request,
    user_data: UserCreate,
    session: Session = Depends(get_session),
    captcha_token: Optional[str] = Header(None, alias="X-Captcha-Token"),
):
    """Alta de cuenta. Es el UNICO endpoint que crea filas sin autenticacion,
    asi que lleva las tres capas: cuota por IP (router publico), captcha
    siempre que este configurado, y la politica de contrasena.

    **Cabecera `X-Captcha-Token`**: token de Cloudflare Turnstile. Va en
    cabecera, no en el cuerpo, para no meter un campo de transporte en
    `UserCreate`, que ademas se usa para validacion y respuesta. Si
    CAPTCHA_ENABLED esta apagado (dev, CI) la cabecera se ignora.

    Se sabe que el 400 "Email already registered" permite enumerar cuentas.
    Ocultarlo exigiria un flujo de confirmacion por correo que esta app no
    tiene (no hay envio de email). Riesgo aceptado y documentado.
    """
    # fail_open=False, al reves que en el login: si Cloudflare no responde, no
    # se crean cuentas. Nadie se queda sin acceso a lo suyo por esperar diez
    # minutos para registrarse, y abrirlo seria justo lo que espera un bot.
    verify_captcha(
        captcha_token,
        client_ip(request),
        fail_open=False,
        session=session,
        request=request,
    )

    existing_user = session.exec(select(User).where(User.mail == user_data.mail)).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered",
        )

    try:
        validate_password_strength(user_data.password)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    db_user = User(
        name=user_data.name,
        mail=user_data.mail,
        password=hash_password(user_data.password),
    )
    session.add(db_user)
    session.commit()
    session.refresh(db_user)

    # Toda cuenta arranca con una wallet default ("todos los movimientos").
    create_default_wallet(db_user.id, session)

    return db_user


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
    y verifica que coincida antes de aplicar el nuevo."""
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
        validate_password_strength(body.new_password)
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
    revoke_all_user_tokens(current_user.id, session)
    return {"message": "Logged out from all devices"}


@router.delete("/me", status_code=status.HTTP_200_OK, dependencies=[Depends(rate_limit(Tier.SENSITIVE))])
@log_action(action=LogAction.DELETE, level=LogLevel.WARNING, table="users")
def deactivate_my_account(
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Soft delete: el usuario desactiva su propia cuenta."""
    current_user.is_active = False
    current_user.updated_at = datetime.now()
    session.add(current_user)
    session.commit()
    # Dar de baja la cuenta tiene que cerrar sus sesiones. /auth/refresh ya
    # rechaza a los inactivos, pero revocar aqui evita dejar tokens canjeables
    # colgando si la cuenta se reactiva mas tarde.
    revoke_all_user_tokens(current_user.id, session)
    return {"message": "Account deactivated successfully", "name": current_user.name}


# =========================================================
# ENDPOINTS DE ADMIN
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

    user.is_active = True
    user.updated_at = datetime.now()
    session.add(user)
    session.commit()
    return {"message": "User reactivated successfully", "user_id": str(user_id), "name": user.name}


@router.post("/{user_id}/reset-password", status_code=status.HTTP_200_OK, dependencies=[Depends(rate_limit(Tier.SENSITIVE))])
@log_action(action=LogAction.UPDATE, level=LogLevel.WARNING, table="users", detail_fn=_reset_password_detail)
def reset_user_password_admin(
    user_id: UUID,
    body: AdminResetPasswordRequest,
    session: Session = Depends(get_session),
    current_admin: User = Depends(get_current_admin),
):
    """Un admin fija una nueva contrasena para un usuario sin conocer la
    anterior (a diferencia de POST /users/me/change-password). Revoca
    todos los refresh tokens del usuario para forzar re-login en todos
    sus dispositivos. No permite tocar la contrasena de OTRO admin."""
    user = session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.is_admin and user.id != current_admin.id:
        raise HTTPException(status_code=400, detail="Cannot reset another admin's password")
    try:
        validate_password_strength(body.new_password)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    user.password = hash_password(body.new_password)
    user.updated_at = datetime.now()
    session.add(user)
    # revoke_all_user_tokens hace su propio commit, persistiendo tambien
    # el cambio de password pendiente en la misma transaccion.
    revoke_all_user_tokens(user.id, session)
    return {"message": "Password reset successfully", "user_id": str(user_id)}


@router.delete("/{user_id}/hard", status_code=status.HTTP_200_OK, dependencies=[Depends(rate_limit(Tier.SENSITIVE))])
@log_action(action=LogAction.DELETE, level=LogLevel.ERROR, table="users")
def hard_delete_user_admin(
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
    session.delete(user)
    session.commit()
    return {"message": "User permanently deleted", "user_id": str(user_id), "name": deleted_name}
