import re
from typing import Iterable, Sequence

import bcrypt

# bcrypt solo considera los primeros 72 bytes de la entrada; a partir de ahi la
# contrasena se truncaria en silencio (dos contrasenas distintas con el mismo
# prefijo de 72 bytes serian equivalentes). Se rechaza explicitamente.
MAX_PASSWORD_BYTES = 72

# Politica minima. Antes eran 8; se subio a 10 porque 8 caracteres con las
# reglas de composicion de aqui ya no es una barrera seria. Solo afecta a
# contrasenas NUEVAS: el login no valida fortaleza, asi que nadie se queda
# fuera de su cuenta por este cambio.
MIN_PASSWORD_LENGTH = 10

# Longitud minima de un token del contexto (nombre/correo) para tenerlo en
# cuenta. Sin esto, un usuario llamado "Al" haria imposible cualquier
# contrasena que contenga "al" (incluida la palabra "final").
_MIN_CONTEXT_TOKEN = 4

# Simbolo = cualquier cosa que no sea letra ni digito.
_SYMBOL_RE = re.compile(r"[^A-Za-z0-9]")

# Separadores para trocear el contexto (nombre completo, correo) en piezas.
_CONTEXT_SPLIT_RE = re.compile(r"[^A-Za-z0-9]+")

# Lista negra corta: las contrasenas mas repetidas de las filtraciones
# publicas, normalizadas a minusculas. No pretende ser exhaustiva (para eso
# haria falta un servicio tipo HIBP); corta el caso obvio de "cumple las
# reglas de composicion pero es de las primeras que prueba cualquier script".
# La comparacion es sobre el texto en minusculas y sin los simbolos/digitos
# de relleno mas comunes (ver _looks_blacklisted).
_COMMON_PASSWORDS = frozenset(
    """
    password passwd contrasena contraseña admin administrator letmein welcome
    qwerty qwertyuiop qwertz asdfgh asdfghjkl zxcvbn zxcvbnm 1234qwer
    123456 1234567 12345678 123456789 1234567890 111111 000000 121212 654321
    abc123 abcdef monkey dragon master shadow sunshine princess princesa
    football baseball basketball soccer futbol superman batman pokemon nintendo
    iloveyou trustno1 whatever computer internet google facebook starwars
    michael jennifer jessica charlie thomas daniel andrew ashley robert
    matrix freedom bailey buster harley hunter jordan ranger tigger pepper
    flower chocolate cookie cheese ginger summer winter america mexico colombia
    changeme default passw0rd p@ssword p@ssw0rd zaq12wsx qazwsx q1w2e3r4
    1q2w3e4r 1qaz2wsx hola holamundo alejandro sebastian guadalupe
    oracle postgres mysql root toor
    """.split()
)


def _normalize_for_blacklist(password: str) -> str:
    """Quita el relleno tipico con el que se intenta 'pasar' una lista negra:
    mayusculas, simbolos y digitos al final. 'Password123!' -> 'password'."""
    lowered = password.lower()
    stripped = re.sub(r"[^a-z]+$", "", lowered)
    return stripped or lowered


def _looks_blacklisted(password: str) -> bool:
    return (
        password.lower() in _COMMON_PASSWORDS
        or _normalize_for_blacklist(password) in _COMMON_PASSWORDS
    )


def _context_tokens(context: Iterable[str]) -> set[str]:
    """Trocea nombre y correo en piezas comparables. Del correo interesa sobre
    todo la parte local ('juan.perez@gmail.com' -> juan, perez), pero el
    dominio tambien se trocea: no cuesta nada y cubre correos corporativos."""
    tokens: set[str] = set()
    for raw in context:
        if not raw:
            continue
        for piece in _CONTEXT_SPLIT_RE.split(raw.lower()):
            if len(piece) >= _MIN_CONTEXT_TOKEN:
                tokens.add(piece)
    return tokens


def validate_password_strength(password: str, *, context: Sequence[str] = ()) -> None:
    """Valida que la contrasena cumpla la politica minima de fortaleza:
    al menos MIN_PASSWORD_LENGTH caracteres, 1 mayuscula, 1 numero y 1 simbolo;
    que no sea una de las contrasenas mas comunes; y que no contenga datos
    personales del propio usuario (`context`: nombre y correo).

    El limite superior (72 bytes, el de bcrypt) se valida AQUI y no solo en
    hash_password: las rutas convierten este ValueError en un 400, mientras que
    el de hash_password se escapaba como 500 (una contrasena larga en el
    registro publico devolvia error de servidor).

    Lanza ValueError con un mensaje legible (en espanol) si no cumple. No se
    aplica en login: los usuarios con contrasenas antiguas deben poder seguir
    entrando; solo se exige al FIJAR una contrasena nueva."""
    problems = []
    if len(password) < MIN_PASSWORD_LENGTH:
        problems.append(f"al menos {MIN_PASSWORD_LENGTH} caracteres")
    if not any(c.isupper() for c in password):
        problems.append("una mayúscula")
    if not any(c.isdigit() for c in password):
        problems.append("un número")
    if not _SYMBOL_RE.search(password):
        problems.append("un símbolo")

    if problems:
        raise ValueError("La contraseña debe tener " + ", ".join(problems) + ".")

    # Se comprueba despues de las reglas de composicion para que el mensaje
    # mas util (lo que falta) gane cuando ambas cosas fallan.
    if len(password.encode("utf-8")) > MAX_PASSWORD_BYTES:
        raise ValueError(
            f"La contraseña no puede superar los {MAX_PASSWORD_BYTES} bytes "
            "(aproximadamente 72 caracteres)."
        )

    if _looks_blacklisted(password):
        raise ValueError(
            "Esa contraseña es demasiado común y aparece en listas de "
            "contraseñas filtradas. Elige otra."
        )

    lowered = password.lower()
    for token in _context_tokens(context):
        if token in lowered:
            raise ValueError(
                "La contraseña no puede contener tu nombre ni tu correo."
            )


def hash_password(plain_password: str) -> str:
    password_bytes = plain_password.encode("utf-8")
    if len(password_bytes) > MAX_PASSWORD_BYTES:
        # Red de seguridad interna: quien llega aqui deberia haber pasado antes
        # por validate_password_strength, que devuelve un 400 legible. Si salta
        # este, es un bug de la ruta (falta la validacion), no entrada mala.
        raise ValueError(f"La contrasena no puede superar los {MAX_PASSWORD_BYTES} bytes")

    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(password_bytes, salt)
    return hashed.decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    password_bytes = plain_password.encode("utf-8")
    hash_bytes = password_hash.encode("utf-8")
    return bcrypt.checkpw(password_bytes, hash_bytes)
