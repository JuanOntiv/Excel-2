"""Pruebas de integracion de las cuotas de escritura (core/rate_limits.py).

Las cuotas van APAGADAS por defecto en la suite (ver conftest.py); cada test de
aqui las enciende con el fixture `rate_limits_on`, que ademas las aprieta para
poder agotarlas en pocas peticiones.
"""
from app.core.rate_limits import Tier


def _new_category(client, headers, name):
    return client.post(
        "/categories/",
        json={"name": name, "type": "expense"},
        headers=headers,
    )


def test_writes_are_limited_and_return_retry_after(client, make_user, login, rate_limits_on):
    rate_limits_on(Tier.WRITE, limit=3, window_seconds=60)
    make_user(mail="a@test.com", password="Secret123")
    headers = login("a@test.com", "Secret123")

    for i in range(3):
        assert _new_category(client, headers, f"Cat {i}").status_code == 201, i

    resp = _new_category(client, headers, "Cat 4")
    assert resp.status_code == 429
    # Mismo contrato que el 429 del login, que es el que el frontend ya sabe leer.
    assert int(resp.headers["Retry-After"]) > 0


def test_quota_is_per_user(client, make_user, login, rate_limits_on):
    """La clave incluye el user_id: que una persona agote su cuota no puede
    dejar sin servicio a las demas (el error que ya se cometio una vez con el
    rate limit del login keyeado por IP)."""
    rate_limits_on(Tier.WRITE, limit=1, window_seconds=60)
    make_user(mail="a@test.com", password="Secret123")
    make_user(mail="b@test.com", password="Secret123")
    headers_a = login("a@test.com", "Secret123")
    headers_b = login("b@test.com", "Secret123")

    assert _new_category(client, headers_a, "A1").status_code == 201
    assert _new_category(client, headers_a, "A2").status_code == 429
    assert _new_category(client, headers_b, "B1").status_code == 201


def test_reads_do_not_consume_the_write_quota(client, make_user, login, rate_limits_on):
    """Regresion del riesgo #2 del plan: transactionsStore y recurringStore
    paginan en lotes de 500 y disparan rafagas de GET al arrancar. Si la
    dependencia de router contara los metodos seguros, abrir la app agotaria la
    cuota sola."""
    rate_limits_on(Tier.WRITE, limit=1, window_seconds=60)
    make_user(mail="a@test.com", password="Secret123")
    headers = login("a@test.com", "Secret123")

    for _ in range(10):
        assert client.get("/categories/", headers=headers).status_code == 200

    # La unica escritura permitida sigue disponible.
    assert _new_category(client, headers, "Cat").status_code == 201


def test_sensitive_tier_runs_out_before_write(client, make_user, login, rate_limits_on):
    """Los endpoints sensibles consumen DOS buckets (el WRITE del router y el
    suyo propio) y manda el mas estricto."""
    rate_limits_on(Tier.WRITE, limit=50, window_seconds=60)
    rate_limits_on(Tier.SENSITIVE, limit=1, window_seconds=300)
    make_user(mail="a@test.com", password="Secret123")
    headers = login("a@test.com", "Secret123")

    body = {"current_password": "WRONG", "new_password": "Nueva#2026x"}
    # Falla por credenciales (400), pero la cuota ya se consumio: contar solo
    # los exitos permitiria tantear contrasenas sin limite.
    assert client.post("/users/me/change-password", json=body, headers=headers).status_code == 400
    assert client.post("/users/me/change-password", json=body, headers=headers).status_code == 429

    # El tier WRITE, mas holgado, sigue disponible.
    assert _new_category(client, headers, "Cat").status_code == 201


def test_export_is_limited_despite_being_a_get(client, make_user, login, rate_limits_on):
    """Unico GET que consume cuota: devuelve TODAS las transacciones sin
    paginar, asi que es la via natural de exfiltracion."""
    rate_limits_on(Tier.EXPORT, limit=2, window_seconds=600)
    make_user(mail="a@test.com", password="Secret123")
    headers = login("a@test.com", "Secret123")

    assert client.get("/transactions/export", headers=headers).status_code == 200
    assert client.get("/transactions/export", headers=headers).status_code == 200
    assert client.get("/transactions/export", headers=headers).status_code == 429


def test_register_is_limited_by_ip_without_a_token(client, rate_limits_on, verification_outbox):
    """El registro usa cuota por IP y no por usuario."""
    rate_limits_on(Tier.PUBLIC, limit=2, window_seconds=3600)

    for i in range(2):
        resp = client.post(
            "/users/register",
            json={"mail": f"u{i}@test.com"},
        )
        assert resp.status_code == 202, resp.text

    resp = client.post(
        "/users/register",
        json={"mail": "u3@test.com"},
    )
    assert resp.status_code == 429
    assert int(resp.headers["Retry-After"]) > 0


def test_execute_pending_has_its_own_bucket(client, make_user, login, rate_limits_on):
    """Riesgo #1 del plan: el frontend dispara execute-pending en cada login.
    Si compartiera el bucket de escritura, abrir varias pestanas gastaria cuota
    sin que el usuario hiciera nada."""
    rate_limits_on(Tier.WRITE, limit=1, window_seconds=60)
    rate_limits_on(Tier.SYSTEM, limit=20, window_seconds=60)
    make_user(mail="a@test.com", password="Secret123")
    headers = login("a@test.com", "Secret123")

    for _ in range(5):
        assert client.post("/recurring-transactions/execute-pending", headers=headers).status_code == 200

    # La unica escritura de dominio permitida sigue intacta.
    assert _new_category(client, headers, "Cat").status_code == 201


def test_nothing_is_limited_when_disabled(client, make_user, login):
    """Con RATE_LIMIT_ENABLED=false (el valor de la suite) no se consume nada.
    La bandera se lee dentro de la dependencia, no al importar."""
    make_user(mail="a@test.com", password="Secret123")
    headers = login("a@test.com", "Secret123")

    for i in range(15):
        assert _new_category(client, headers, f"Cat {i}").status_code == 201


def test_retry_after_is_exposed_to_allowed_cors_origin(client, make_user, login, rate_limits_on):
    rate_limits_on(Tier.WRITE, limit=1, window_seconds=60)
    make_user(mail="cors@test.com", password="Secret123")
    headers = {**login("cors@test.com", "Secret123"), "Origin": "http://localhost:3000"}

    assert _new_category(client, headers, "First").status_code == 201
    response = _new_category(client, headers, "Second")
    assert response.status_code == 429
    assert int(response.headers["Retry-After"]) > 0
    assert response.headers["Access-Control-Allow-Origin"] == headers["Origin"]
    exposed = response.headers["Access-Control-Expose-Headers"].lower().split(",")
    assert "retry-after" in [header.strip() for header in exposed]

    headers["Origin"] = "https://untrusted.example"
    response = _new_category(client, headers, "Third")
    assert response.status_code == 429
    assert "Access-Control-Allow-Origin" not in response.headers
