"""Transporte local para comprobar el flujo de correo en desarrollo y CI."""
from email.message import EmailMessage
from tempfile import NamedTemporaryFile
from urllib.parse import urlencode, urlsplit

from app.core.config import settings


def email_delivery_configured() -> bool:
    return not settings.IS_PRODUCTION and bool(settings.EMAIL_TEST_OUTBOX)


def send_verification_email(mail: str, token: str) -> None:
    if not email_delivery_configured():
        raise RuntimeError("No hay un transporte de correo habilitado")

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
    link = f"{origin.scheme}://{origin.netloc}/verify-email#{urlencode({'token': token})}"

    message = EmailMessage()
    message["From"] = "no-reply@finanzas.test"
    message["To"] = mail
    message["Subject"] = "Confirma tu correo"
    message.set_content(
        "Abre este enlace para confirmar tu correo y elegir tus datos de acceso.\n\n"
        f"{link}\n\n"
        "El enlace vence en 30 minutos. Si no solicitaste el registro, ignora este mensaje.\n"
    )
    with NamedTemporaryFile(dir=settings.EMAIL_TEST_OUTBOX, suffix=".eml", delete=False) as outbox_file:
        outbox_file.write(message.as_bytes())
