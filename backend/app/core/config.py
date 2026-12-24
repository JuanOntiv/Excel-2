"""
Configuracion central de la aplicacion.
Lee todo desde variables de entorno, con valores por defecto solo para
desarrollo local (NUNCA usar estos defaults en produccion).
"""
import os
import time
from functools import lru_cache
from zoneinfo import ZoneInfo

from app.utils.database_url import normalize_database_url
from app.utils.quota import Quota


def _env_flag(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def _parse_quota(raw: str | None, default: str) -> Quota:
    """Lee una cuota en formato "limite/segundos" (ej. "120/60" = 120
    peticiones por minuto). Si el valor es invalido se cae al default en vez
    de tumbar el arranque: una variable mal escrita en Render no deberia
    dejar la API abajo, y el default siempre es mas estricto que no limitar."""
    for candidate in (raw, default):
        if not candidate:
            continue
        try:
            limit_s, _, window_s = candidate.strip().partition("/")
            return Quota(limit=int(limit_s), window_seconds=int(window_s))
        except (ValueError, TypeError):
            continue
    raise ValueError(f"Cuota por defecto invalida: {default!r}")


def _apply_timezone() -> str:
    """Fija la zona de todo el proceso: date.today() decide recurrencias y
    vencimientos, y las horas se guardan sin zona y el navegador las lee como
    locales. En un servidor en UTC ambas cosas quedarían desplazadas."""
    name = os.getenv("APP_TIMEZONE", "").strip() or "America/Mexico_City"
    try:
        ZoneInfo(name)
    except (KeyError, ValueError, OSError) as exc:
        raise RuntimeError(f"APP_TIMEZONE no es una zona horaria válida: {name!r}") from exc
    os.environ["TZ"] = name
    time.tzset()
    return name


class Settings:
    APP_TIMEZONE: str = _apply_timezone()

    # --- Entorno ---
    # "development" | "production". Solo decide que se expone de mas en local
    # (Swagger); no cambia ninguna regla de negocio ni de autorizacion.
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")
    IS_PRODUCTION: bool = ENVIRONMENT.strip().lower() == "production"

    # --- Base de datos ---
    DATABASE_URL: str = normalize_database_url(os.getenv(
        "DATABASE_URL",
        "postgresql+psycopg2://postgres:postgres@db:5432/finanzas_db"
    ))

    # create_all() al arrancar es comodo en local, pero el esquema lo gobierna
    # Alembic: en un despliegue es una escritura de esquema en cada boot. La
    # imagen de Docker lo apaga porque start.sh ya migra; el default activo
    # solo cubre arrancar uvicorn a mano, sin Docker ni Alembic.
    RUN_CREATE_ALL_ON_STARTUP: bool = _env_flag("RUN_CREATE_ALL_ON_STARTUP", True)

    # --- JWT ---
    # Sin valor por defecto A PROPOSITO: es la clave con la que se firman los
    # access tokens, asi que un default en el repo equivale a publicarla —
    # cualquiera podria fabricar un token valido para el user_id que quisiera.
    # Si falta, la app no arranca (ver get_settings) en vez de arrancar
    # insegura en silencio. Generar con `openssl rand -hex 32`.
    JWT_SECRET_KEY: str = os.getenv("JWT_SECRET_KEY", "")
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "15"))
    # 14 dias, no 30: el refresh token rota en cada uso, asi que la ventana
    # larga solo servia para que un token robado y nunca usado siguiera
    # siendo canjeable durante un mes. Acortarlo no cuesta nada al usuario
    # activo (cada peticion renueva la ventana).
    REFRESH_TOKEN_EXPIRE_DAYS: int = int(os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", "14"))

    # --- Rate limiting de login ---
    # El bloqueo es POR CUENTA (el correo introducido), no por IP: detras de un
    # proxy todas las peticiones llegan con la misma IP y el bloqueo acabaria
    # siendo global. Tras LOGIN_MAX_ATTEMPTS fallos seguidos sobre la misma
    # cuenta se bloquea, con castigo progresivo segun LOGIN_LOCKOUT_LADDER:
    # 1 min el primer bloqueo, 5 min el segundo, 15 min del tercero en
    # adelante. Sin fallos durante LOGIN_STRIKE_DECAY_SECONDS se olvida todo.
    LOGIN_MAX_ATTEMPTS: int = int(os.getenv("LOGIN_MAX_ATTEMPTS", "5"))
    LOGIN_LOCKOUT_LADDER_SECONDS: tuple[int, ...] = tuple(
        int(x) for x in os.getenv("LOGIN_LOCKOUT_LADDER_SECONDS", "60,300,900").split(",") if x.strip()
    )
    LOGIN_STRIKE_DECAY_SECONDS: int = int(os.getenv("LOGIN_STRIKE_DECAY_SECONDS", "3600"))

    # --- CORS ---
    # Origenes permitidos para el frontend, como lista separada por comas.
    # Se lee de entorno para no tener que tocar codigo cada vez que cambia un
    # dominio (en Render se define como variable del servicio).
    CORS_ALLOWED_ORIGINS: list[str] = [
        o.strip()
        for o in os.getenv(
            "CORS_ALLOWED_ORIGINS",
            "http://localhost:3000",
        ).split(",")
        if o.strip()
    ]
    # Los deploys de preview de Vercel usan un subdominio distinto por rama y
    # por commit, asi que no se pueden enumerar. Se acotan con un regex ligado
    # al nombre del proyecto: NO usar `.*\.vercel\.app` (abriria la API a
    # cualquier sitio alojado en Vercel).
    # Ejemplo: ^https://mi-proyecto-[a-z0-9-]+\.vercel\.app$
    # Vacio = None: solo valen los origenes de la lista.
    CORS_ALLOWED_ORIGIN_REGEX: str | None = (
        os.getenv("CORS_ALLOWED_ORIGIN_REGEX", "").strip() or None
    )

    # --- Cuotas de peticiones (ver utils/quota.py y core/rate_limits.py) ---
    # A diferencia del backoff del login, esto cuenta peticiones CORRECTAS por
    # usuario y por tier, y solo se aplica a metodos de escritura (mas el
    # export, que es GET pero devuelve todo el historial de una).
    #
    # Los defaults son deliberadamente holgados: 120 escrituras por minuto es
    # unas 20 veces el pico de una persona usando la app. El objetivo es cortar
    # scripts, no molestar a nadie. Se ajustan por variable de entorno, con
    # formato "limite/segundos", sin tocar codigo.
    RATE_LIMIT_ENABLED: bool = _env_flag("RATE_LIMIT_ENABLED", True)
    RATE_LIMIT_WRITE: Quota = _parse_quota(os.getenv("RATE_LIMIT_WRITE"), "120/60")
    RATE_LIMIT_SENSITIVE: Quota = _parse_quota(os.getenv("RATE_LIMIT_SENSITIVE"), "5/300")
    RATE_LIMIT_EXPORT: Quota = _parse_quota(os.getenv("RATE_LIMIT_EXPORT"), "5/600")
    RATE_LIMIT_SYSTEM: Quota = _parse_quota(os.getenv("RATE_LIMIT_SYSTEM"), "20/60")
    RATE_LIMIT_PUBLIC_REGISTER: Quota = _parse_quota(os.getenv("RATE_LIMIT_PUBLIC_REGISTER"), "3/3600")

    RATE_LIMIT_EMAIL_VERIFICATION: Quota = _parse_quota(os.getenv("RATE_LIMIT_EMAIL_VERIFICATION"), "10/600")

    # --- Verificación de correo ---
    EMAIL_PROVIDER: str = os.getenv("EMAIL_PROVIDER", "outbox").strip().lower()
    EMAIL_TEST_OUTBOX: str = os.getenv("EMAIL_TEST_OUTBOX", "")
    EMAIL_FROM: str = os.getenv("EMAIL_FROM", "").strip()
    RESEND_API_KEY: str = os.getenv("RESEND_API_KEY", "").strip()
    EMAIL_VERIFICATION_FRONTEND_ORIGIN: str = os.getenv(
        "EMAIL_VERIFICATION_FRONTEND_ORIGIN", "http://localhost:3000"
    )

    # --- Captcha (Cloudflare Turnstile) ---
    # Apagado por defecto para que dev, CI y cualquier arranque sin configurar
    # funcionen igual que antes. En produccion, encenderlo sin secret es un
    # error de configuracion y get_settings() lo rechaza.
    CAPTCHA_ENABLED: bool = _env_flag("CAPTCHA_ENABLED", False)
    TURNSTILE_SECRET_KEY: str = os.getenv("TURNSTILE_SECRET_KEY", "")
    # Cuantos fallos sobre una cuenta hacen falta para exigir captcha en el
    # login. El backoff por cuenta ya frena la fuerza bruta clasica; el captcha
    # cubre el credential stuffing distribuido (muchas cuentas, pocos intentos
    # en cada una) sin castigar a quien se equivoca una vez.
    CAPTCHA_LOGIN_FAILURE_THRESHOLD: int = int(os.getenv("CAPTCHA_LOGIN_FAILURE_THRESHOLD", "2"))

    # --- Limite de tamano del cuerpo de la peticion ---
    # Todos los bodies de esta API son objetos pequenos; no hay subida de
    # ficheros. 256 KiB sobra y corta el envio de payloads absurdos.
    MAX_REQUEST_BYTES: int = int(os.getenv("MAX_REQUEST_BYTES", str(256 * 1024)))

    # --- Hosts permitidos (TrustedHostMiddleware) ---
    # Solo se aplica en produccion Y si la variable trae algo: dejarlo activo
    # con una lista incompleta romperia el health check de Render, que llega
    # con el host interno del servicio.
    ALLOWED_HOSTS: list[str] = [
        h.strip() for h in os.getenv("ALLOWED_HOSTS", "").split(",") if h.strip()
    ]


@lru_cache
def get_settings() -> Settings:
    settings = Settings()

    # Fallar al arrancar, no en la primera peticion: un backend en pie que
    # firma tokens con una clave conocida es peor que un backend caido.
    if not settings.JWT_SECRET_KEY.strip():
        raise RuntimeError(
            "JWT_SECRET_KEY no esta definida. Es la clave con la que se firman "
            "los access tokens. Genera una con `openssl rand -hex 32` y cargala "
            "como variable de entorno (en local va en el .env; en Render, en la "
            "seccion Environment del servicio)."
        )

    # Mismo criterio que con JWT_SECRET_KEY: si el captcha esta encendido sin
    # secret, verify_captcha seria un no-op silencioso y el registro quedaria
    # abierto creyendo que esta protegido. Mejor no arrancar.
    if settings.IS_PRODUCTION and settings.CAPTCHA_ENABLED and not settings.TURNSTILE_SECRET_KEY.strip():
        raise RuntimeError(
            "CAPTCHA_ENABLED esta activo pero falta TURNSTILE_SECRET_KEY. Sin la "
            "clave secreta no se puede verificar ningun token de Turnstile, asi "
            "que el captcha no protegeria nada. Cargala como variable de entorno "
            "(en Render, seccion Environment del servicio) o apaga CAPTCHA_ENABLED."
        )

    return settings


settings = get_settings()
