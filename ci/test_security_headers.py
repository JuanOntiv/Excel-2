"""Cabeceras de seguridad y limite de tamano del cuerpo
(app/middleware/security_headers.py)."""
from app.core.config import settings


def test_static_security_headers_are_present(client):
    resp = client.get("/")
    assert resp.status_code == 200
    assert resp.headers["X-Content-Type-Options"] == "nosniff"
    assert resp.headers["X-Frame-Options"] == "DENY"
    assert resp.headers["Referrer-Policy"] == "no-referrer"
    assert "geolocation=()" in resp.headers["Permissions-Policy"]
    assert resp.headers["Cross-Origin-Opener-Policy"] == "same-origin"
    # Las respuestas llevan datos financieros: nada de cache.
    assert resp.headers["Cache-Control"] == "no-store"
    assert resp.headers["Content-Security-Policy"] == "default-src 'none'; frame-ancestors 'none'"


def test_hsts_is_absent_outside_production(client):
    """En local se sirve por HTTP; un HSTS cacheado para localhost romperia
    otros proyectos en el mismo host."""
    assert not settings.IS_PRODUCTION
    assert "Strict-Transport-Security" not in client.get("/").headers


def test_docs_are_exempt_from_the_api_csp(client):
    """Swagger carga su JS de un CDN: con default-src 'none' se veria en
    blanco. Solo existe fuera de produccion, asi que la excepcion no llega al
    despliegue."""
    resp = client.get("/docs")
    assert resp.status_code == 200
    assert "Content-Security-Policy" not in resp.headers
    # El resto de cabeceras si se aplican.
    assert resp.headers["X-Content-Type-Options"] == "nosniff"


def test_oversized_body_is_413(client, monkeypatch):
    monkeypatch.setattr(settings, "MAX_REQUEST_BYTES", 100, raising=False)
    resp = client.post(
        "/users/register",
        json={"name": "X" * 500, "mail": "grande@test.com", "password": "Fuerte#2026x"},
    )
    assert resp.status_code == 413
    assert resp.json()["detail"] == "Request body too large"


def test_normal_body_passes_the_size_check(client, monkeypatch):
    monkeypatch.setattr(settings, "MAX_REQUEST_BYTES", 100_000, raising=False)
    resp = client.post(
        "/users/register",
        json={"name": "X", "mail": "normal@test.com", "password": "Fuerte#2026x"},
    )
    assert resp.status_code == 201
