"""Configuracion compartida de pytest para la suite de CI.

Las pruebas corren contra una base de datos Postgres REAL (no SQLite): este
proyecto ya fue mordido por diferencias especificas de Postgres (tipos ENUM,
UUID), asi que probar sobre el mismo motor que produccion evita falsos verdes.

La URL de la BD se toma de la variable de entorno DATABASE_URL; si no existe se
usa una local por defecto. En GitHub Actions la provee el `services: postgres`
del workflow (.github/workflows/ci.yml).
"""
import os
import sys
from email import policy
from email.parser import BytesParser
from urllib.parse import parse_qs, urlsplit

# 1) El backend debe ser importable como paquete `app` sin instalar nada:
#    agregamos backend/ al path ANTES de importar cualquier modulo de la app.
_REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(_REPO_ROOT, "backend"))

# 2) Config leida en tiempo de import (app.core.config usa lru_cache), asi que
#    las variables de entorno deben quedar fijadas ANTES de importar la app.
os.environ.setdefault(
    "DATABASE_URL",
    "postgresql+psycopg2://postgres:postgres@localhost:5432/finanzas_test",
)
os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key-not-for-prod")
os.environ.setdefault("ACCESS_TOKEN_EXPIRE_MINUTES", "15")
os.environ.setdefault("REFRESH_TOKEN_EXPIRE_DAYS", "30")
# Las cuotas y el captcha se apagan por defecto: la mayoria de los tests hacen
# rafagas de peticiones que no tienen nada que ver con lo que prueban. Los
# tests que SI los prueban los encienden con el fixture `rate_limits_on` /
# monkeypatch. Tiene que quedar fijado ANTES de importar la app: app.core.config
# lee el entorno al importar y cachea el resultado con lru_cache.
os.environ.setdefault("RATE_LIMIT_ENABLED", "false")
os.environ.setdefault("CAPTCHA_ENABLED", "false")

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlmodel import SQLModel, Session

# Importar el paquete de modelos registra TODAS las tablas en SQLModel.metadata
# (necesario para create_all y para resolver las relaciones por string).
import app.models  # noqa: F401,E402
from app.db.db import engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import User  # noqa: E402
from app.utils.password import hash_password  # noqa: E402
from app.routes.auth import login_rate_limiter  # noqa: E402
from app.core.config import settings  # noqa: E402
from app.core import rate_limits  # noqa: E402
from app.utils.quota import Quota, QuotaLimiter  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _create_schema():
    """Crea el esquema una vez para toda la sesion de tests y lo elimina al
    final. drop_all elimina tambien los tipos ENUM (a diferencia de un
    downgrade de Alembic), dejando la BD limpia."""
    SQLModel.metadata.create_all(engine)
    yield
    SQLModel.metadata.drop_all(engine)


@pytest.fixture(autouse=True)
def _clean_tables():
    """Aisla cada test: vacia todas las tablas al terminar. TRUNCATE ...
    CASCADE es rapido y respeta las FKs; RESTART IDENTITY reinicia secuencias."""
    yield
    table_names = ", ".join(f'"{t.name}"' for t in SQLModel.metadata.sorted_tables)
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {table_names} RESTART IDENTITY CASCADE"))


@pytest.fixture(autouse=True)
def _reset_rate_limiter():
    """El limiter de login guarda estado en memoria del proceso (por cuenta).
    Como varios tests reutilizan los mismos correos, se limpia antes y despues
    de cada test para que no se filtren intentos entre casos."""
    login_rate_limiter.clear()
    yield
    login_rate_limiter.clear()


@pytest.fixture(autouse=True)
def _reset_quota_limiters():
    """Espejo de _reset_rate_limiter para las cuotas de escritura: tambien
    guardan estado en memoria del proceso, y la clave incluye el user_id, que
    cambia en cada test. Se limpia igualmente por si un test enciende las
    cuotas y deja el bucket a medias."""
    rate_limits.reset_all()
    yield
    rate_limits.reset_all()


@pytest.fixture
def rate_limits_on(monkeypatch):
    """Enciende las cuotas y las aprieta para poder agotarlas en pocas
    peticiones. Devuelve una funcion para ajustar el tier que interese.

    RATE_LIMIT_ENABLED se lee DENTRO de la dependencia (no al importar), que es
    justo lo que hace posible este monkeypatch.
    """
    monkeypatch.setattr(rate_limits.settings, "RATE_LIMIT_ENABLED", True, raising=False)

    def _set(tier, limit, window_seconds=60):
        limiter = QuotaLimiter(Quota(limit=limit, window_seconds=window_seconds))
        monkeypatch.setitem(rate_limits._LIMITERS, tier, limiter)
        return limiter

    return _set


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def db_session():
    with Session(engine) as session:
        yield session


@pytest.fixture
def make_user():
    """Crea un usuario directamente en la BD (evita depender del endpoint de
    registro cuando queremos controlar is_admin/is_active). Devuelve un dict
    con la contrasena en claro para poder loguear despues."""
    def _make(
        mail="user@test.com",
        password="Password123",
        name="Test User",
        is_admin=False,
        is_active=True,
    ):
        with Session(engine) as session:
            user = User(
                name=name,
                mail=mail,
                password=hash_password(password),
                is_admin=is_admin,
                is_active=is_active,
            )
            session.add(user)
            session.commit()
            session.refresh(user)
            return {
                "id": str(user.id),
                "mail": mail,
                "password": password,
                "name": name,
                "is_admin": is_admin,
            }

    return _make


@pytest.fixture
def login(client):
    """Devuelve headers de Authorization para un usuario. El login es
    form-encoded (OAuth2PasswordRequestForm): username = mail."""
    def _login(mail, password):
        resp = client.post(
            "/auth/login",
            data={"username": mail, "password": password},
        )
        assert resp.status_code == 200, resp.text
        return {"Authorization": f"Bearer {resp.json()['access_token']}"}

    return _login


@pytest.fixture
def admin(make_user):
    return make_user(mail="admin@test.com", password="AdminPass123", name="Admin", is_admin=True)


@pytest.fixture
def admin_headers(admin, login):
    return login(admin["mail"], admin["password"])



@pytest.fixture
def verification_outbox(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "EMAIL_PROVIDER", "outbox")
    monkeypatch.setattr(settings, "IS_PRODUCTION", False)
    monkeypatch.setattr(settings, "EMAIL_TEST_OUTBOX", str(tmp_path))
    monkeypatch.setattr(settings, "EMAIL_VERIFICATION_FRONTEND_ORIGIN", "https://finanzas.test")

    def _messages():
        messages = []
        for path in sorted(tmp_path.glob("*.eml"), key=lambda path: path.stat().st_mtime_ns):
            message = BytesParser(policy=policy.default).parsebytes(path.read_bytes())
            link = next(line for line in message.get_content().splitlines() if line.startswith("https://"))
            url = urlsplit(link)
            assert url.netloc == "finanzas.test"
            assert url.path == "/verify-email"
            assert not url.query
            messages.append((str(message["To"]), parse_qs(url.fragment)["token"][0]))
        return messages

    return _messages


@pytest.fixture
def registration_token(client, verification_outbox):
    def _request(mail="nuevo@test.com"):
        assert client.post("/users/register", json={"mail": mail}).status_code == 202
        recipient, token = verification_outbox()[-1]
        assert recipient == mail
        return token

    return _request
