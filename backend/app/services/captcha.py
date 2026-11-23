"""Verificacion de captcha con Cloudflare Turnstile.

Por que Turnstile y no hCaptcha o reCAPTCHA v3: es gratis e ilimitado (el plan
free de hCaptcha tiene tope), su modo *managed* es invisible para la mayoria de
usuarios legitimos —importante, porque el registro es el embudo de entrada—,
da un veredicto binario en vez del *score* opaco de reCAPTCHA v3 (donde hay que
elegir un umbral a ciegas), y no alimenta el grafo publicitario de Google, que
en una app financiera es superficie legal que no hace falta.

Sin dependencia nueva: `httpx` solo esta en ci/requirements-test.txt, y para un
POST form-encoded basta `urllib.request` de la stdlib. Los endpoints que llaman
aqui son `def` sincronos, asi que FastAPI los ejecuta en el threadpool y el
`urlopen` bloqueante no para el event loop (si ocupa un hilo hasta 4 s, lo cual
a este volumen es irrelevante).

DONDE se exige captcha y donde no: solo tiene sentido en endpoints SIN
autenticar (registro y login), porque lo unico que responde es "¿es un humano?".
En una operacion ya autenticada —cambiar la contrasena, dar de baja la cuenta—
el atacante realista no es un bot anonimo sino alguien con la sesion
secuestrada, y ese resolveria el captcha sin problema; ahi lo que protege es la
re-autenticacion por contrasena (step-up), no un captcha.
"""
import json
import urllib.error
import urllib.parse
import urllib.request
from typing import Optional

from fastapi import HTTPException, Request, status
from sqlmodel import Session

from app.core.config import settings
from app.models.logs import LogAction

_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"
_TIMEOUT_SECONDS = 4


class CaptchaUnavailable(Exception):
    """Cloudflare no contesto (timeout, 5xx, respuesta ilegible). Distinto de
    'el token es malo': aqui no sabemos nada, y cada endpoint decide si eso
    deja pasar o no."""


def _siteverify(token: str, remote_ip: Optional[str]) -> dict:
    """POST form-encoded a Cloudflare. Punto unico de salida a la red y, por
    tanto, el punto de monkeypatch de los tests: la suite nunca sale a
    internet."""
    payload = {"secret": settings.TURNSTILE_SECRET_KEY, "response": token}
    if remote_ip:
        payload["remoteip"] = remote_ip

    data = urllib.parse.urlencode(payload).encode("utf-8")
    request = urllib.request.Request(
        _VERIFY_URL,
        data=data,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=_TIMEOUT_SECONDS) as response:
            return json.loads(response.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, ValueError, OSError) as exc:
        raise CaptchaUnavailable(str(exc)) from exc


def captcha_active() -> bool:
    """El captcha solo esta operativo si esta encendido Y hay secret. Sin
    secret, verificar es imposible; en produccion `get_settings()` ni siquiera
    deja arrancar en ese estado (ver core/config.py)."""
    return settings.CAPTCHA_ENABLED and bool(settings.TURNSTILE_SECRET_KEY.strip())


def verify_captcha(
    token: Optional[str],
    remote_ip: Optional[str] = None,
    *,
    fail_open: bool,
    session: Optional[Session] = None,
    request: Optional[Request] = None,
) -> None:
    """Valida un token de Turnstile. No devuelve nada; lanza si no pasa.

    - 400 si falta el token (el cliente no resolvio el desafio).
    - 403 si Cloudflare lo rechaza (token invalido, caducado o ya usado: los
      tokens son de UN SOLO USO, de ahi el reset del widget en el frontend).

    `fail_open` decide que pasa si Cloudflare no responde:
    - En el LOGIN va en True: una caida de un tercero no puede dejar a la gente
      fuera de su propio dinero.
    - En el REGISTRO va en False: nadie se muere por no poder crear una cuenta
      durante diez minutos, y abrirlo seria justo lo que espera un bot.
    Ambos casos quedan registrados como evento SECURITY.
    """
    if not captcha_active():
        return

    # Import local: security_events no depende de captcha, pero mantener la
    # importacion aqui deja claro que solo se usa para auditar.
    from app.services.security_events import record_security_event

    def _log(detail: str) -> None:
        if session is None:
            return
        record_security_event(
            session,
            action=LogAction.LOGIN,
            detail=detail,
            request=request,
        )

    if not token or not token.strip():
        _log("Captcha ausente en una peticion que lo exige")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Captcha required",
        )

    try:
        result = _siteverify(token.strip(), remote_ip)
    except CaptchaUnavailable as exc:
        _log(f"Proveedor de captcha no disponible ({exc}); fail_open={fail_open}")
        if fail_open:
            return
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Captcha verification is temporarily unavailable. Try again shortly.",
        )

    if not result.get("success"):
        codes = ", ".join(result.get("error-codes") or []) or "sin detalle"
        _log(f"Captcha rechazado por el proveedor ({codes})")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Captcha verification failed",
        )
