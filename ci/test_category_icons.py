def _headers(make_user, login, mail="iconos@test.com"):
    user = make_user(mail=mail)
    return login(user["mail"], user["password"])


def _new_category(client, headers):
    resp = client.post("/categories/", json={"name": "Mascotas", "type": "expense"}, headers=headers)
    assert resp.status_code == 201, resp.text
    return resp.json()["id"]


def _icon(client, headers, category_id):
    return next(c for c in client.get("/categories/", headers=headers).json() if c["id"] == category_id)["icon"]


def test_el_icono_se_guarda_y_se_puede_quitar(client, make_user, login):
    headers = _headers(make_user, login)
    category_id = _new_category(client, headers)
    assert _icon(client, headers, category_id) is None

    url = f"/categories/{category_id}/preferences"
    assert client.patch(url, json={"icon": "paw"}, headers=headers).json()["icon"] == "paw"
    assert _icon(client, headers, category_id) == "paw"
    assert client.get(f"/categories/{category_id}", headers=headers).json()["icon"] == "paw"
    renamed = client.patch(f"/categories/{category_id}", json={"name": "Perro"}, headers=headers)
    assert renamed.json()["icon"] == "paw"

    # Cambiar otra preferencia no lo borra; null sí.
    client.patch(url, json={"color": "#0f766e"}, headers=headers)
    assert _icon(client, headers, category_id) == "paw"
    client.patch(url, json={"icon": None}, headers=headers)
    assert _icon(client, headers, category_id) is None


def test_rechaza_claves_que_no_son_un_identificador_corto(client, make_user, login):
    headers = _headers(make_user, login)
    url = f"/categories/{_new_category(client, headers)}/preferences"
    for bad in ("", "Paw", "<svg>", "a" * 31):
        assert client.patch(url, json={"icon": bad}, headers=headers).status_code == 422, bad
