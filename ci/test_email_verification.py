from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from hashlib import sha256

from sqlmodel import select

from app.core.rate_limits import Tier
from app.models.email_verification import EmailVerification
from app.models.users import User
from app.services import email_verification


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
    from app.core.config import settings

    monkeypatch.setattr(settings, "EMAIL_TEST_OUTBOX", "")
    make_user(mail=MAIL)
    registered = client.post("/users/register", json={"mail": MAIL})
    resends = [_resend(client, mail) for mail in (MAIL, "unknown@test.com")]
    assert all(response.status_code == 503 for response in (registered, *resends))
    assert all(response.json() == registered.json() for response in resends)
