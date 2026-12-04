"""Recuperación administrativa con un buzón verificado en el registro."""
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from email import policy
from email.parser import BytesParser
from hashlib import sha256
from threading import Barrier
from urllib.parse import parse_qs, urlsplit
from uuid import UUID

import pytest

from app.core.rate_limits import Tier
from app.models import AccountRecovery, User
from app.routes.auth import _login_key, login_rate_limiter
from app.services import account_recovery
from app.services.email_delivery import EmailDeliveryError

OLD_PASSWORD = "PlumaVerde8&"
NEW_PASSWORD = "EstrellaVioleta4#"


@pytest.fixture
def account(client, registration_token):
    mail = "titular@test.com"
    response = client.post("/users/verify-email", json={
        "token": registration_token(mail), "name": "Berta", "password": OLD_PASSWORD,
    })
    assert response.status_code == 201
    assert response.json()["email_verified"] is True
    return response.json()


@pytest.fixture
def recovery(client, account, admin, admin_headers, tmp_path):
    def issue():
        previous = set(tmp_path.glob("*.eml"))
        response = client.post(
            f"/users/{account['id']}/account-recovery",
            headers=admin_headers,
            json={"current_password": admin["password"]},
        )
        assert response.status_code == 202, response.text
        path, = set(tmp_path.glob("*.eml")) - previous
        message = BytesParser(policy=policy.default).parsebytes(path.read_bytes())
        assert str(message["To"]) == account["mail"]
        link = next(line for line in message.get_content().splitlines() if line.startswith("https://"))
        url = urlsplit(link)
        assert (url.netloc, url.path, url.query) == ("finanzas.test", "/recover-account", "")
        token = parse_qs(url.fragment)["token"][0]
        assert token not in response.text
        return token

    return issue


def redeem(client, token, password=NEW_PASSWORD):
    return client.post("/auth/recover-account", json={"token": token, "new_password": password})


def sign_in(client, account, password):
    return client.post("/auth/login", data={"username": account["mail"], "password": password})


def test_recovery_requires_admin_password_and_replaces_direct_reset(client, account, admin_headers):
    url = f"/users/{account['id']}/account-recovery"
    assert client.post(url, json={"current_password": "incorrecta"}).status_code == 401
    assert client.post(url, headers=admin_headers, json={"current_password": "incorrecta"}).status_code == 400
    assert client.post(
        f"/users/{account['id']}/reset-password",
        headers=admin_headers,
        json={"current_password": "AdminPass123", "new_password": NEW_PASSWORD},
    ).status_code == 404


def test_recovery_requires_verified_email(client, make_user, admin, admin_headers, tmp_path):
    account = make_user()
    response = client.post(
        f"/users/{account['id']}/account-recovery", headers=admin_headers,
        json={"current_password": admin["password"]},
    )
    assert response.status_code == 409
    assert not list(tmp_path.glob("*.eml"))


def test_recovery_is_single_use_and_revokes_sessions(client, account, recovery, db_session):
    old = sign_in(client, account, OLD_PASSWORD).json()
    token = recovery()
    assert sign_in(client, account, OLD_PASSWORD).status_code == 200
    assert client.get("/users/me", headers={"Authorization": f"Bearer {old['access_token']}"}).status_code == 200
    pending = db_session.get(AccountRecovery, UUID(account["id"]))
    assert pending.token_hash == sha256(token.encode()).hexdigest()

    assert redeem(client, token, "débil").status_code == 400
    assert redeem(client, token).status_code == 200
    assert redeem(client, token).status_code == 400
    assert client.post("/auth/refresh", json={"refresh_token": old["refresh_token"]}).status_code == 401
    assert client.get("/users/me", headers={"Authorization": f"Bearer {old['access_token']}"}).status_code == 401
    assert sign_in(client, account, OLD_PASSWORD).status_code == 401
    assert sign_in(client, account, NEW_PASSWORD).status_code == 200


@pytest.mark.parametrize("is_active", [True, False])
def test_admin_target_keeps_role_and_activation(client, account, recovery, db_session, is_active):
    user = db_session.get(User, UUID(account["id"]))
    user.is_admin = True
    user.is_active = is_active
    db_session.commit()

    assert redeem(client, recovery()).status_code == 200
    db_session.refresh(user)
    assert user.is_admin is True
    assert user.is_active is is_active
    assert sign_in(client, account, NEW_PASSWORD).status_code == (200 if is_active else 401)


def test_recovery_clears_login_backoff_only_after_redeeming(client, account, recovery):
    for _ in range(login_rate_limiter.max_attempts):
        login_rate_limiter.register_failure(_login_key(account["mail"]))
    assert sign_in(client, account, OLD_PASSWORD).status_code == 429
    token = recovery()
    assert sign_in(client, account, OLD_PASSWORD).status_code == 429
    assert redeem(client, token).status_code == 200
    assert sign_in(client, account, NEW_PASSWORD).status_code == 200


def test_expired_and_replaced_links_are_rejected(client, account, recovery, db_session):
    first = recovery()
    second = recovery()
    assert redeem(client, first).status_code == 400
    pending = db_session.get(AccountRecovery, UUID(account["id"]))
    pending.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    db_session.commit()
    assert redeem(client, second).status_code == 400


def test_failed_delivery_preserves_previous_link(client, account, recovery, admin, admin_headers, monkeypatch):
    token = recovery()

    def fail_delivery(mail, token):
        raise EmailDeliveryError("Simulated failure")

    monkeypatch.setattr(account_recovery, "send_account_recovery_email", fail_delivery)
    response = client.post(
        f"/users/{account['id']}/account-recovery", headers=admin_headers,
        json={"current_password": admin["password"]},
    )
    assert response.status_code == 503
    assert "Simulated failure" not in response.text
    assert redeem(client, token).status_code == 200


def test_email_change_revokes_verification_and_pending_link(client, account, recovery, login, admin, admin_headers):
    token = recovery()
    headers = login(account["mail"], OLD_PASSWORD)
    assert client.patch("/users/me", json={"mail": account["mail"]}, headers=headers).json()["email_verified"]
    changed = client.patch("/users/me", json={"mail": "otro@test.com"}, headers=headers)
    assert changed.status_code == 200
    assert changed.json()["email_verified"] is False
    assert redeem(client, token).status_code == 400
    assert client.post(
        f"/users/{account['id']}/account-recovery", headers=admin_headers,
        json={"current_password": admin["password"]},
    ).status_code == 409


def test_password_change_revokes_pending_link(client, account, recovery, login):
    token = recovery()
    headers = login(account["mail"], OLD_PASSWORD)
    assert client.post(
        "/users/me/change-password",
        headers=headers,
        json={"current_password": OLD_PASSWORD, "new_password": NEW_PASSWORD},
    ).status_code == 200
    assert redeem(client, token).status_code == 400


def test_concurrent_redemptions_have_one_winner(client, recovery):
    token = recovery()
    barrier = Barrier(2)

    def submit():
        barrier.wait(timeout=10)
        return redeem(client, token).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: submit(), range(2)))
    assert sorted(results) == [200, 400]


def test_public_redemption_has_ip_quota(client, rate_limits_on):
    rate_limits_on(Tier.EMAIL_VERIFICATION, limit=1)
    assert redeem(client, "x" * 43).status_code == 400
    assert redeem(client, "x" * 43).status_code == 429


def test_hard_delete_cascades_recovery_link(client, account, recovery, admin_headers, db_session):
    token = recovery()
    assert client.delete(f"/users/{account['id']}/hard", headers=admin_headers).status_code == 200
    assert db_session.get(AccountRecovery, UUID(account["id"])) is None
    assert redeem(client, token).status_code == 400
