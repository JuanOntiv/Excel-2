"""Pruebas del captcha (Cloudflare Turnstile).

El unico punto de salida a la red es `_siteverify`, y todos los tests lo
sustituyen con monkeypatch: la suite nunca llama a Cloudflare.
"""
import pytest

from app.services import captcha as captcha_service
from app.services.captcha import CaptchaUnavailable


@pytest.fixture
def captcha_on(monkeypatch):
    """Enciende el captcha y devuelve una funcion para fijar la respuesta que
    'daria' Cloudflare (o la excepcion que lanzaria)."""
    monkeypatch.setattr(captcha_service.settings, "CAPTCHA_ENABLED", True, raising=False)
    monkeypatch.setattr(captcha_service.settings, "TURNSTILE_SECRET_KEY", "secret-de-test", raising=False)

    def _respond(result=None, raises=None):
        def _fake(token, remote_ip):
            if raises is not None:
                raise raises
            return result

        monkeypatch.setattr(captcha_service, "_siteverify", _fake)

    _respond({"success": True})
    return _respond


def _register(client, headers=None, mail="nuevo@test.com"):
    return client.post(
        "/users/register",
        json={"mail": mail},
        headers=headers or {},
    )


def test_disabled_captcha_lets_registration_through(client, verification_outbox):
    """Por defecto (dev, CI) el captcha esta apagado y la cabecera sobra."""
    assert _register(client).status_code == 202


def test_register_without_token_is_400(client, captcha_on):
    resp = _register(client)
    assert resp.status_code == 400
    assert resp.json()["detail"] == "Captcha required"


def test_register_with_rejected_token_is_403(client, captcha_on):
    captcha_on({"success": False, "error-codes": ["invalid-input-response"]})
    resp = _register(client, headers={"X-Captcha-Token": "malo"})
    assert resp.status_code == 403


def test_register_with_valid_token_is_202(client, captcha_on, verification_outbox):
    resp = _register(client, headers={"X-Captcha-Token": "bueno"})
    assert resp.status_code == 202


def test_register_fails_closed_when_provider_is_down(client, captcha_on):
    """Decision explicita: en el REGISTRO se falla cerrado. Nadie se queda sin
    acceso a lo suyo por no poder registrarse diez minutos, y abrirlo seria
    justo lo que espera un bot."""
    captcha_on(raises=CaptchaUnavailable("timeout"))
    resp = _register(client, headers={"X-Captcha-Token": "loquesea"})
    assert resp.status_code == 503


def test_resend_uses_fail_closed_captcha(client, captcha_on):
    body = {"mail": "nuevo@test.com"}
    assert client.post("/users/resend-verification", json=body).status_code == 400
    captcha_on(raises=CaptchaUnavailable("timeout"))
    assert client.post(
        "/users/resend-verification", json=body, headers={"X-Captcha-Token": "token"},
    ).status_code == 503


# ---------- Login: captcha escalado ----------

def test_login_asks_for_captcha_only_after_the_threshold(client, make_user, captcha_on, monkeypatch):
    monkeypatch.setattr(captcha_service.settings, "CAPTCHA_LOGIN_FAILURE_THRESHOLD", 2, raising=False)
    make_user(mail="a@test.com", password="Secret123")

    # Primer fallo: nada de captcha todavia.
    first = client.post("/auth/login", data={"username": "a@test.com", "password": "mala"})
    assert first.status_code == 401
    assert first.json()["captcha_required"] is False

    # Segundo fallo: se alcanza el umbral y el backend avisa.
    second = client.post("/auth/login", data={"username": "a@test.com", "password": "mala"})
    assert second.status_code == 401
    assert second.json()["captcha_required"] is True

    # Ahora, sin token, ni siquiera se comprueban las credenciales.
    assert client.post(
        "/auth/login", data={"username": "a@test.com", "password": "Secret123"}
    ).status_code == 400

    # Con un token valido, el login correcto pasa.
    ok = client.post(
        "/auth/login",
        data={"username": "a@test.com", "password": "Secret123"},
        headers={"X-Captcha-Token": "bueno"},
    )
    assert ok.status_code == 200, ok.text


def test_login_fails_open_when_provider_is_down(client, make_user, captcha_on, monkeypatch):
    """Al reves que el registro: una caida de Cloudflare no puede dejar a la
    gente fuera de su propio dinero, sobre todo cuando el backoff por cuenta
    sigue activo por debajo."""
    monkeypatch.setattr(captcha_service.settings, "CAPTCHA_LOGIN_FAILURE_THRESHOLD", 1, raising=False)
    make_user(mail="a@test.com", password="Secret123")

    assert client.post("/auth/login", data={"username": "a@test.com", "password": "mala"}).status_code == 401

    captcha_on(raises=CaptchaUnavailable("timeout"))
    resp = client.post(
        "/auth/login",
        data={"username": "a@test.com", "password": "Secret123"},
        headers={"X-Captcha-Token": "loquesea"},
    )
    assert resp.status_code == 200
