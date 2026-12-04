"""Compone y entrega correos mediante el proveedor configurado."""
from email.message import EmailMessage
from tempfile import NamedTemporaryFile
from urllib.parse import urlencode, urlsplit

import httpx

from app.core.config import settings

_RESEND_URL = "https://api.resend.com/emails"
_RESEND_TIMEOUT_SECONDS = 5


class EmailDeliveryError(Exception):
    """El proveedor no confirmó la aceptación del mensaje."""


def email_delivery_configured() -> bool:
    if settings.EMAIL_PROVIDER == "outbox":
        return not settings.IS_PRODUCTION and bool(settings.EMAIL_TEST_OUTBOX)
    if settings.EMAIL_PROVIDER == "resend":
        return bool(settings.RESEND_API_KEY and settings.EMAIL_FROM)
    return False


def _send_with_resend(mail: str, subject: str, body: str) -> None:
    try:
        response = httpx.post(
            _RESEND_URL,
            headers={"Authorization": f"Bearer {settings.RESEND_API_KEY}"},
            json={"from": settings.EMAIL_FROM, "to": [mail], "subject": subject, "text": body},
            timeout=_RESEND_TIMEOUT_SECONDS,
            follow_redirects=False,
        )
        response.raise_for_status()
        result = response.json()
    except (httpx.HTTPError, ValueError):
        raise EmailDeliveryError("Resend no confirmó la aceptación del mensaje") from None

    if not isinstance(result, dict) or not isinstance(result.get("id"), str) or not result["id"].strip():
        raise EmailDeliveryError("Resend no devolvió un identificador de mensaje")


def _email_link(path: str, token: str) -> str:
    origin = urlsplit(settings.EMAIL_VERIFICATION_FRONTEND_ORIGIN)
    if (
        origin.scheme not in {"http", "https"}
        or not origin.hostname
        or origin.username is not None
        or origin.path not in {"", "/"}
        or origin.query
        or origin.fragment
    ):
        raise ValueError("EMAIL_VERIFICATION_FRONTEND_ORIGIN debe ser un origen HTTP(S)")
    return f"{origin.scheme}://{origin.netloc}{path}#{urlencode({'token': token})}"


def send_verification_email(mail: str, token: str) -> None:
    link = _email_link("/verify-email", token)
    body = (
        "Abre este enlace para confirmar tu correo y elegir tus datos de acceso.\n\n"
        f"{link}\n\n"
        "El enlace vence en 30 minutos. Si no solicitaste el registro, ignora este mensaje.\n"
    )
    _send_email(mail, "Confirma tu correo", body)


def send_account_recovery_email(mail: str, token: str) -> None:
    link = _email_link("/recover-account", token)
    body = (
        "Abre este enlace para elegir una contraseña nueva para tu cuenta.\n\n"
        f"{link}\n\n"
        "El enlace vence en 30 minutos y se puede usar una sola vez. "
        "Si no solicitaste la recuperación, ignora este mensaje.\n"
    )
    _send_email(mail, "Recupera tu cuenta", body)


def _send_email(mail: str, subject: str, body: str) -> None:
    if not email_delivery_configured():
        raise EmailDeliveryError("No hay un transporte de correo habilitado")
    if settings.EMAIL_PROVIDER == "resend":
        _send_with_resend(mail, subject, body)
        return

    message = EmailMessage()
    message["From"] = "no-reply@finanzas.test"
    message["To"] = mail
    message["Subject"] = subject
    message.set_content(body)
    with NamedTemporaryFile(dir=settings.EMAIL_TEST_OUTBOX, suffix=".eml", delete=False) as outbox_file:
        outbox_file.write(message.as_bytes())
