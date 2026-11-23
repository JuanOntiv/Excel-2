"""Pruebas de la política de fortaleza de contraseña: se exige al FIJAR una
contrasena (registro, cambio propio, reset de admin), no al iniciar sesion."""
import pytest


# Cada una falla una sola regla (todas las demas cumplen).
WEAK_PASSWORDS = [
    "Ab1!xy",       # 6 caracteres: por debajo del minimo (10)
    "Contra1!",     # 8 caracteres: valia antes de subir el minimo a 10
    "lowercase1!",  # sin mayuscula
    "NoDigits!!",   # sin numero
    "NoSymbol123",  # sin simbolo
    "Qwerty1234!",  # cumple la composicion pero esta en la lista negra
]

STRONG = "Strong1!pass"


@pytest.mark.parametrize("pw", WEAK_PASSWORDS)
def test_registration_rejects_weak_password(client, pw, registration_token):
    resp = client.post(
        "/users/verify-email",
        json={"name": "X", "token": registration_token("weak@test.com"), "password": pw},
    )
    assert resp.status_code == 400


def test_registration_accepts_strong_password(client, registration_token):
    resp = client.post(
        "/users/verify-email",
        json={"name": "X", "token": registration_token("fuerte@test.com"), "password": STRONG},
    )
    assert resp.status_code == 201


def test_change_password_rejects_weak(client, make_user, login):
    make_user(mail="a@test.com", password="Secret123!")
    headers = login("a@test.com", "Secret123!")
    resp = client.post(
        "/users/me/change-password",
        json={"current_password": "Secret123!", "new_password": "weakpass"},
        headers=headers,
    )
    assert resp.status_code == 400


def test_admin_reset_rejects_weak(client, admin, admin_headers, make_user):
    victim = make_user(mail="b@test.com", password="Secret123!")
    resp = client.post(
        f"/users/{victim['id']}/reset-password",
        json={"new_password": "weakpass", "current_password": "AdminPass123"},
        headers=admin_headers,
    )
    assert resp.status_code == 400


def test_validate_password_strength_unit():
    """Prueba directa del validador, independiente de la capa HTTP."""
    from app.utils.password import validate_password_strength

    # Valida sin lanzar.
    validate_password_strength("Strong1!pass")

    for weak in WEAK_PASSWORDS:
        with pytest.raises(ValueError):
            validate_password_strength(weak)


def test_password_cannot_contain_name_or_mail():
    """La contrasena no puede construirse con los datos que el propio
    formulario acaba de pedir."""
    from app.utils.password import validate_password_strength

    with pytest.raises(ValueError):
        validate_password_strength("Juanito#2026", context=("Juan Perez", "juan@test.com"))
    with pytest.raises(ValueError):
        validate_password_strength("Micorreo#1x", context=("Ana", "micorreo@test.com"))

    # Un token corto del contexto no bloquea nada: si "ana" contara, cualquier
    # contrasena con "manana" dentro seria invalida.
    validate_password_strength("Manana#2026x", context=("Ana", "ana@test.com"))


def test_registration_rejects_password_over_bcrypt_limit(client, registration_token):
    """bcrypt solo mira 72 bytes. hash_password lanzaba ValueError sin que
    nadie lo capturara, asi que una contrasena larga devolvia 500 en el
    registro publico. Ahora el limite lo valida la politica -> 400."""
    resp = client.post(
        "/users/verify-email",
        json={"name": "X", "token": registration_token("largo@test.com"), "password": "A" * 100 + "a1!"},
    )
    assert resp.status_code == 400
