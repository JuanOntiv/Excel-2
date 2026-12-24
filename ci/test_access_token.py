"""Contrato de los access tokens, independiente de la biblioteca que los firma."""
import base64
import hashlib
import hmac
import json
import time
from uuid import uuid4

import pytest

from app.auth.jwt import create_access_token, decode_access_token
from app.core.config import settings


def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def _token(payload, *, key=None, alg="HS256"):
    signed = ".".join(_b64(json.dumps(part).encode()) for part in ({"alg": alg, "typ": "JWT"}, payload))
    if alg == "none":
        return f"{signed}."
    signature = hmac.new((key or settings.JWT_SECRET_KEY).encode(), signed.encode(), hashlib.sha256).digest()
    return f"{signed}.{_b64(signature)}"


def _payload(user_id, **changes):
    return {"sub": str(user_id), "exp": int(time.time()) + 60, "type": "access", "recovery_version": 2, **changes}


def test_access_token_roundtrip_and_standard_hs256():
    user_id = uuid4()
    assert decode_access_token(create_access_token(user_id, 3)) == (user_id, 3)
    # Un HS256 estándar sigue siendo válido: cambiar de biblioteca no cierra sesiones.
    assert decode_access_token(_token(_payload(user_id))) == (user_id, 2)


@pytest.mark.parametrize("token", [
    lambda u: _token(_payload(u), key="otra-clave-que-no-es-la-del-servidor"),
    lambda u: _token(_payload(u), alg="none"),
    lambda u: _token(_payload(u, exp=int(time.time()) - 1)),
    lambda u: _token(_payload(u, type="refresh")),
    lambda u: _token(_payload("no-es-un-uuid")),
    lambda u: _token({k: v for k, v in _payload(u).items() if k != "sub"}),
    lambda u: "no.es.jwt",
    lambda u: "",
], ids=["otra-clave", "sin-firma", "vencido", "tipo", "sub-invalido", "sin-sub", "malformado", "vacio"])
def test_invalid_access_tokens_are_rejected(token):
    assert decode_access_token(token(uuid4())) is None
