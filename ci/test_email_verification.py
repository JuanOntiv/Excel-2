import json
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest
from sqlmodel import select

from app.core.config import settings
from app.core.rate_limits import Tier
from app.models.email_verification import EmailVerification
from app.models.users import User
from app.services import email_delivery, email_verification


MAIL = "nuevo@test.com"
PASSWORD = "Secret123!"


def _confirm(client, token):
    return client.post("/users/verify-email", json={"token": token, "name": "Nuevo", "password": PASSWORD})


def _resend(client, mail=MAIL, **kwargs):
    return client.post("/users/resend-verification", json={"mail": mail}, **kwargs)


def test_registration_creates_user_and_wallet_only_after_confirmation(client, db_session, login, registration_token):
    token = registration_token()
    assert db_session.exec(select(User).where(User.mail == MAIL)).first() is None
    pending = db_session.get(EmailVerification, MAIL)
    assert pending.token_hash == sha256(token.encode()).hexdigest()
    assert timedelta() < pending.expires_at - datetime.now(UTC) <= timedelta(minutes=30)
    assert client.post("/auth/login", data={"username": MAIL, "password": PASSWORD}).status_code == 401

    response = _confirm(client, token)
    assert response.status_code == 201, response.text
    assert response.json()["mail"] == MAIL
    assert response.json()["is_active"] is True
    assert response.json()["is_admin"] is False
    db_session.expire_all()
    assert db_session.get(EmailVerification, MAIL) is None

    headers = login(MAIL, PASSWORD)
    wallets = client.get("/wallets/", headers=headers)
    assert wallets.status_code == 200
    assert [(wallet["name"], wallet["is_default"]) for wallet in wallets.json()] == [("General", True)]


def test_existing_accounts_keep_access_and_receive_no_registration_email(client, make_user, login, verification_outbox):
    active = make_user(mail=MAIL)
    inactive = make_user(mail="inactive@test.com", is_active=False)

    for account in (active, inactive):
        registered = client.post("/users/register", json={"mail": account["mail"]})
        assert registered.status_code == 202
        assert _resend(client, account["mail"]).json() == registered.json()

    assert verification_outbox() == []
    headers = login(active["mail"], active["password"])
    assert client.get("/users/me", headers=headers).json()["id"] == active["id"]
    response = client.post("/auth/login", data={"username": inactive["mail"], "password": inactive["password"]})
    assert response.status_code == 401


def test_expired_token_is_rejected_and_resend_replaces_it(client, db_session, registration_token, verification_outbox):
    old_token = registration_token()
    pending = db_session.get(EmailVerification, MAIL)
    pending.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    db_session.commit()

    assert _confirm(client, old_token).status_code == 400
    assert _resend(client).status_code == 202
    _, new_token = verification_outbox()[-1]
    assert new_token != old_token
    assert _confirm(client, old_token).status_code == 400
    assert _confirm(client, new_token).status_code == 201
    assert _confirm(client, new_token).status_code == 400


def test_token_cannot_be_redeemed_concurrently(client, registration_token, db_session):
    token = registration_token()
    with ThreadPoolExecutor(max_workers=2) as pool:
        statuses = list(pool.map(lambda _: _confirm(client, token).status_code, range(2)))

    assert sorted(statuses) == [201, 400]
    assert len(db_session.exec(select(User).where(User.mail == MAIL)).all()) == 1


def test_resend_returns_same_response_and_respects_cooldown(
    client, db_session, registration_token, make_user, verification_outbox,
):
    old_token = registration_token()
    make_user(mail="existing@test.com")
    responses = [_resend(client, mail) for mail in (MAIL, "existing@test.com", "unknown@test.com")]
    assert all(response.status_code == 202 for response in responses)
    assert all(response.json() == responses[0].json() for response in responses)
    assert verification_outbox() == [(MAIL, old_token)]

    pending = db_session.get(EmailVerification, MAIL)
    pending.expires_at -= email_verification.RESEND_COOLDOWN
    db_session.commit()
    assert _resend(client).json() == responses[0].json()
    _, new_token = verification_outbox()[-1]
    assert new_token != old_token
    assert _confirm(client, old_token).status_code == 400
    assert _confirm(client, new_token).status_code == 201


def test_registration_delivery_failure_can_be_retried(client, db_session, monkeypatch, verification_outbox, caplog):
    def unavailable(mail, token):
        raise OSError(f"Could not send {token} to {mail}")

    with monkeypatch.context() as patch:
        patch.setattr(email_verification, "send_verification_email", unavailable)
        response = client.post("/users/register", json={"mail": MAIL})
    assert response.status_code == 202
    assert verification_outbox() == []
    assert "Falló la entrega" in caplog.text
    assert MAIL not in caplog.text
    assert db_session.get(EmailVerification, MAIL).token_hash is None
    assert db_session.exec(select(User).where(User.mail == MAIL)).first() is None

    assert _resend(client).json() == response.json()
    _, token = verification_outbox()[-1]
    assert _confirm(client, token).status_code == 201


def test_failed_resend_keeps_the_previous_link(client, db_session, registration_token, monkeypatch):
    token = registration_token()
    pending = db_session.get(EmailVerification, MAIL)
    pending.expires_at -= email_verification.RESEND_COOLDOWN
    db_session.commit()

    def unavailable(mail, token):
        raise TimeoutError

    monkeypatch.setattr(email_verification, "send_verification_email", unavailable)
    assert _resend(client).status_code == 202
    assert _confirm(client, token).status_code == 201


def test_email_verification_has_a_separate_public_quota(client, rate_limits_on, verification_outbox):
    rate_limits_on(Tier.EMAIL_VERIFICATION, limit=1, window_seconds=600)
    assert _resend(client, "unknown@test.com").status_code == 202
    assert client.post("/users/register", json={"mail": MAIL}).status_code == 202
    assert _resend(client).status_code == 429


def test_registration_rejects_an_invalid_address(client, verification_outbox):
    assert client.post("/users/register", json={"mail": "invalid@test..com"}).status_code == 422
    assert verification_outbox() == []



def test_unconfigured_delivery_disables_new_email_requests(client, make_user, monkeypatch):
    monkeypatch.setattr(settings, "EMAIL_PROVIDER", "outbox")
    monkeypatch.setattr(settings, "EMAIL_TEST_OUTBOX", "")
    make_user(mail=MAIL)
    registered = client.post("/users/register", json={"mail": MAIL})
    resends = [_resend(client, mail) for mail in (MAIL, "unknown@test.com")]
    assert all(response.status_code == 503 for response in (registered, *resends))
    assert all(response.json() == registered.json() for response in resends)


@pytest.fixture
def resend_provider(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "EMAIL_PROVIDER", "resend")
    monkeypatch.setattr(settings, "RESEND_API_KEY", "test-resend-key")
    monkeypatch.setattr(settings, "EMAIL_FROM", "Finsy <onboarding@resend.dev>")
    monkeypatch.setattr(settings, "EMAIL_TEST_OUTBOX", str(tmp_path))
    monkeypatch.setattr(settings, "EMAIL_VERIFICATION_FRONTEND_ORIGIN", "http://localhost:3000")

    def mock_provider(*outcomes):
        requests = []
        responses = iter(outcomes)

        def handle(request):
            requests.append(request)
            outcome = next(responses)
            if outcome == "timeout":
                raise httpx.ReadTimeout("timeout", request=request)
            if outcome == "invalid_json":
                return httpx.Response(200, text="invalid JSON")
            if outcome == "missing_id":
                return httpx.Response(200, json={})
            if outcome == 200:
                return httpx.Response(200, json={"id": "mock-email-id"})
            return httpx.Response(outcome, json={"message": request.content.decode()})

        def post(url, **kwargs):
            with httpx.Client(transport=httpx.MockTransport(handle)) as transport_client:
                return transport_client.post(url, **kwargs)

        monkeypatch.setattr(email_delivery.httpx, "post", post)
        return requests

    return mock_provider


def _resend_token(request):
    assert str(request.url) == "https://api.resend.com/emails"
    assert request.method == "POST"
    assert request.headers["Authorization"] == "Bearer test-resend-key"
    payload = json.loads(request.content)
    assert payload["from"] == "Finsy <onboarding@resend.dev>"
    assert payload["to"] == [MAIL]
    assert payload["subject"] == "Confirma tu correo"
    link = next(line for line in payload["text"].splitlines() if line.startswith("http://"))
    url = urlsplit(link)
    assert (url.netloc, url.path, url.query) == ("localhost:3000", "/verify-email", "")
    return parse_qs(url.fragment)["token"][0]


@pytest.mark.parametrize("failure", [401, 403, 429, 500, "timeout", "invalid_json", "missing_id"])
def test_resend_provider_first_failure_can_be_retried(
    client, db_session, resend_provider, tmp_path, caplog, failure,
):
    requests = resend_provider(failure, 200)
    response = client.post("/users/register", json={"mail": MAIL})
    assert response.status_code == 202
    failed_token = _resend_token(requests[0])
    pending = db_session.get(EmailVerification, MAIL)
    assert pending.token_hash is None
    assert pending.expires_at is None
    assert "Falló la entrega" in caplog.text
    assert all(value not in caplog.text for value in (MAIL, failed_token, "test-resend-key"))
    assert _confirm(client, failed_token).status_code == 400

    retry = _resend(client)
    assert retry.status_code == 202
    assert retry.json() == response.json()
    assert _confirm(client, _resend_token(requests[1])).status_code == 201
    assert list(tmp_path.glob("*.eml")) == []


def test_resend_provider_failure_keeps_previous_link(client, db_session, resend_provider):
    requests = resend_provider(200, 503)
    registered = client.post("/users/register", json={"mail": MAIL})
    assert registered.status_code == 202
    old_token = _resend_token(requests[0])
    pending = db_session.get(EmailVerification, MAIL)
    pending.expires_at -= email_verification.RESEND_COOLDOWN
    expires_at = pending.expires_at
    db_session.commit()

    retry = _resend(client)
    assert retry.status_code == 202
    assert retry.json() == registered.json()
    db_session.refresh(pending)
    assert pending.expires_at == expires_at
    assert _confirm(client, _resend_token(requests[1])).status_code == 400
    assert _confirm(client, old_token).status_code == 201


@pytest.mark.parametrize(
    "provider,production,sender,key,configured",
    [
        ("outbox", False, "", "", True),
        ("outbox", True, "", "", False),
        ("resend", True, "onboarding@resend.dev", "test-key", True),
        ("resend", False, "", "test-key", False),
        ("resend", False, "onboarding@resend.dev", "", False),
        ("unknown", False, "onboarding@resend.dev", "test-key", False),
    ],
)
def test_delivery_uses_only_selected_provider(
    monkeypatch, provider, production, sender, key, configured,
):
    monkeypatch.setattr(settings, "EMAIL_PROVIDER", provider)
    monkeypatch.setattr(settings, "IS_PRODUCTION", production)
    monkeypatch.setattr(settings, "EMAIL_TEST_OUTBOX", "/tmp")
    monkeypatch.setattr(settings, "EMAIL_FROM", sender)
    monkeypatch.setattr(settings, "RESEND_API_KEY", key)
    assert email_delivery.email_delivery_configured() is configured
