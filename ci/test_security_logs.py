"""Eventos de seguridad: `LogLevel.SECURITY` existia en el enum desde el
principio y no lo escribia nadie (app/services/security_events.py)."""
from sqlmodel import Session, select

from app.db.db import engine
from app.models.logs import Log, LogLevel


def _security_logs():
    with Session(engine) as session:
        return session.exec(
            select(Log).where(Log.level == LogLevel.SECURITY)
        ).all()


def test_failed_login_is_recorded_with_ip(client, make_user):
    """El commit tiene que ir ANTES del rechazo: si el log quedara pendiente,
    se lo llevaria el rollback y el evento no existiria."""
    make_user(mail="a@test.com", password="Secret123")
    assert client.post("/auth/login", data={"username": "a@test.com", "password": "mala"}).status_code == 401

    events = _security_logs()
    assert len(events) == 1
    assert "Login fallido" in events[0].detail
    assert events[0].ip  # TestClient llega como "testclient"


def test_failed_login_on_unknown_mail_is_also_recorded(client):
    """Sin user_id, porque la cuenta no existe. Se registra igual: es
    justamente el patron que delata un ataque de enumeracion."""
    assert client.post("/auth/login", data={"username": "fantasma@test.com", "password": "x"}).status_code == 401

    events = _security_logs()
    assert len(events) == 1
    assert events[0].user_id is None


def test_admin_403_is_recorded(client, make_user, login):
    make_user(mail="a@test.com", password="Secret123")
    headers = login("a@test.com", "Secret123")
    assert client.get("/users/", headers=headers).status_code == 403

    events = _security_logs()
    assert len(events) == 1
    assert "ruta de admin" in events[0].detail
    assert "/users/" in events[0].detail


def test_password_change_is_recorded_and_notified(client, make_user, login):
    make_user(mail="a@test.com", password="Secret123")
    headers = login("a@test.com", "Secret123")
    resp = client.post(
        "/users/me/change-password",
        json={"current_password": "Secret123", "new_password": "Nueva#2026x"},
        headers=headers,
    )
    assert resp.status_code == 200, resp.text

    details = [e.detail for e in _security_logs()]
    assert any("Contrasena cambiada" in d for d in details)


def test_security_logs_endpoint_requires_admin(client, make_user, login):
    make_user(mail="a@test.com", password="Secret123")
    headers = login("a@test.com", "Secret123")
    assert client.get("/logs/security", headers=headers).status_code == 403


def test_security_logs_endpoint_returns_events_for_admin(client, admin, admin_headers):
    # Un fallo de otra cuenta: el admin debe verlo aunque no sea suyo.
    client.post("/auth/login", data={"username": "otro@test.com", "password": "x"})

    resp = client.get("/logs/security", headers=admin_headers)
    assert resp.status_code == 200
    body = resp.json()
    assert len(body) >= 1
    assert all(entry["level"] == "SECURITY" for entry in body)


def test_export_is_audited(client, make_user, login):
    """El export devuelve el historial entero de una: cada descarga deja
    rastro."""
    make_user(mail="a@test.com", password="Secret123")
    headers = login("a@test.com", "Secret123")
    assert client.get("/transactions/export", headers=headers).status_code == 200

    details = [e.detail for e in _security_logs()]
    assert any("Export de" in d for d in details)
