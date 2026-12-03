from uuid import UUID

from sqlmodel import select

from app.models.categories import Category, CategoryType
from app.models.notifications import Notification, NotificationType


def test_transaction_notifications_are_owned_and_only_for_successful_writes(client, db_session, make_user, login):
    owner = make_user()
    other = make_user(mail="other@test.com")
    headers = login(owner["mail"], owner["password"])
    other_headers = login(other["mail"], other["password"])
    category = Category(name="Ingresos", type=CategoryType.INCOME)
    db_session.add(category)
    db_session.commit()
    payload = {"name": "Sueldo", "amount": 100, "type": "income", "date": "2026-11-01T00:00:00", "category_id": str(category.id)}
    created = client.post("/transactions/", json=payload, headers=headers)
    assert created.status_code == 201, created.text
    transaction_id = created.json()["id"]
    assert client.patch(f"/transactions/{transaction_id}", json={"name": "Otro"}, headers=other_headers).status_code == 404
    assert client.patch(f"/transactions/{transaction_id}", json={"name": "Sueldo"}, headers=headers).status_code == 200
    assert client.patch(f"/transactions/{transaction_id}", json={"name": "Actualizado"}, headers=headers).status_code == 200
    assert client.delete(f"/transactions/{transaction_id}", headers=headers).status_code == 200
    assert client.delete(f"/transactions/{transaction_id}", headers=headers).status_code == 404
    rows = db_session.exec(select(Notification).where(Notification.user_id == UUID(owner["id"])).order_by(Notification.created_at)).all()
    assert [row.type for row in rows] == [NotificationType.TRANSACTION_CREATED, NotificationType.TRANSACTION_UPDATED, NotificationType.TRANSACTION_DELETED]
    assert all(str(row.entity_id) == transaction_id for row in rows)
    assert not db_session.exec(select(Notification).where(Notification.user_id == UUID(other["id"]))).all()


def test_reactivation_notifies_only_on_transition(client, db_session, admin_headers, make_user):
    user = make_user(is_active=False)
    for _ in range(2):
        assert client.post(f"/users/{user['id']}/reactivate", headers=admin_headers).status_code == 200
    rows = db_session.exec(select(Notification).where(Notification.user_id == UUID(user["id"]))).all()
    assert [row.type for row in rows] == [NotificationType.SECURITY_ACCOUNT_REACTIVATED]


def test_logout_all_notifies_owner_without_duplicate_password_notifications(client, db_session, make_user, login):
    owner = make_user()
    other = make_user(mail="other@test.com")
    headers = login(owner["mail"], owner["password"])
    session = client.post("/auth/login", data={"username": owner["mail"], "password": owner["password"]})
    assert session.status_code == 200
    refresh_token = session.json()["refresh_token"]
    assert client.post("/users/me/logout-all", headers=headers).status_code == 200
    assert client.post("/auth/refresh", json={"refresh_token": refresh_token}).status_code == 401
    rows = db_session.exec(select(Notification).where(Notification.user_id == UUID(owner["id"]))).all()
    assert [row.type for row in rows] == [NotificationType.SECURITY_SESSIONS_CLOSED]
    assert not db_session.exec(select(Notification).where(Notification.user_id == UUID(other["id"]))).all()
