"""Emite y consume enlaces de recuperación para un correo verificado."""
import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlmodel import Session, select

from app.auth.jwt import revoke_all_user_tokens
from app.models.account_recovery import AccountRecovery
from app.models.users import User
from app.services.email_delivery import send_account_recovery_email
from app.utils.password import hash_password, validate_password_strength

TOKEN_TTL = timedelta(minutes=30)


class InvalidRecoveryToken(Exception):
    pass


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def remove_recovery_link(session: Session, user_id: UUID) -> None:
    pending = session.get(AccountRecovery, user_id)
    if pending is not None:
        session.delete(pending)


def issue_recovery_link(session: Session, user: User) -> None:
    # El solicitante mantiene bloqueada la fila del usuario hasta el commit.
    token = secrets.token_urlsafe(32)
    pending = session.get(AccountRecovery, user.id) or AccountRecovery(user_id=user.id)
    pending.token_hash = _hash_token(token)
    pending.expires_at = datetime.now(UTC) + TOKEN_TTL
    session.add(pending)
    session.flush()
    send_account_recovery_email(user.mail, token)


def redeem_recovery_link(session: Session, token: str, password: str) -> User:
    token_hash = _hash_token(token)
    user_id = session.exec(
        select(AccountRecovery.user_id).where(AccountRecovery.token_hash == token_hash)
    ).first()
    if user_id is None:
        raise InvalidRecoveryToken
    user = session.get(User, user_id, with_for_update=True)
    pending = session.get(AccountRecovery, user_id)
    if (
        user is None or not user.email_verified or pending is None
        or pending.token_hash != token_hash or pending.expires_at <= datetime.now(UTC)
    ):
        raise InvalidRecoveryToken

    validate_password_strength(password, context=(user.name, user.mail))
    user.password = hash_password(password)
    user.updated_at = datetime.now()
    user.recovery_version += 1
    session.delete(pending)
    revoke_all_user_tokens(user.id, session, commit=False)
    return user
