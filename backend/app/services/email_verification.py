"""Emite enlaces de registro y completa el alta al canjearlos."""
import hashlib
import logging
import secrets
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import literal
from sqlalchemy.dialects.postgresql import insert
from sqlmodel import Session, select

from app.db.db import engine
from app.models.email_verification import EmailVerification
from app.models.logs import Log, LogAction, LogLevel
from app.models.users import User
from app.services.email_delivery import send_verification_email
from app.services.wallets import create_default_wallet
from app.utils.password import hash_password, validate_password_strength

logger = logging.getLogger(__name__)
TOKEN_TTL = timedelta(minutes=30)
RESEND_COOLDOWN = timedelta(minutes=1)


class InvalidVerificationToken(Exception):
    pass


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def prepare_registration(mail: str, session: Session) -> None:
    # Guarda la solicitud antes de responder para que se pueda reenviar aunque
    # el proceso se interrumpa antes de intentar la primera entrega.
    available = select(literal(mail)).where(~select(User.id).where(User.mail == mail).exists())
    session.execute(
        insert(EmailVerification).from_select(["mail"], available).on_conflict_do_nothing()
    )
    session.commit()


def request_verification(mail: str) -> None:
    """Se ejecuta después de responder para que la entrega no filtre elegibilidad."""
    try:
        with Session(engine) as session:
            pending = session.exec(
                select(EmailVerification).where(EmailVerification.mail == mail).with_for_update()
            ).first()
            if pending is None:
                return
            if session.exec(select(User.id).where(User.mail == mail)).first() is not None:
                session.delete(pending)
                session.commit()
                return

            now = datetime.now(UTC)
            if pending.expires_at and pending.expires_at - TOKEN_TTL + RESEND_COOLDOWN > now:
                return

            token = secrets.token_urlsafe(32)
            pending.token_hash = _hash_token(token)
            pending.expires_at = now + TOKEN_TTL
            session.flush()
            send_verification_email(mail, token)
            session.commit()
    except Exception as exc:
        # El cierre de sesión revierte el cambio y conserva cualquier enlace anterior.
        # Algunos transportes incluyen el destinatario o el mensaje en la excepción.
        logger.error("Falló la entrega del correo de verificación (%s)", type(exc).__name__)


def confirm_registration(token: str, name: str, password: str, session: Session) -> User:
    pending = session.exec(
        select(EmailVerification)
        .where(EmailVerification.token_hash == _hash_token(token))
        .with_for_update()
    ).first()
    if pending is None or pending.expires_at is None or pending.expires_at <= datetime.now(UTC):
        raise InvalidVerificationToken

    validate_password_strength(password, context=(name, pending.mail))
    user_id: UUID | None = session.execute(
        insert(User)
        .values(name=name, mail=pending.mail, password=hash_password(password), email_verified=True)
        .on_conflict_do_nothing(index_elements=[User.mail])
        .returning(User.id)
    ).scalar_one_or_none()
    if user_id is None:
        raise InvalidVerificationToken

    create_default_wallet(user_id, session, commit=False)
    session.add(Log(
        user_id=user_id,
        action=LogAction.CREATE,
        level=LogLevel.INFO,
        table="users",
        detail=name,
    ))
    session.delete(pending)
    session.commit()
    return session.get_one(User, user_id)
