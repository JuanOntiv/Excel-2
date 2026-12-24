# Endurecimiento de seguridad

Resumen de lo implementado, las decisiones que se tomaron y lo que queda
pendiente de hacer a mano (variables de entorno y verificación en producción).

## Qué protege qué

| Capa | Dónde | Cubre |
|---|---|---|
| Backoff progresivo por cuenta | `app/utils/rate_limit.py` (ya existía) | Fuerza bruta sobre `/auth/login` |
| Cuotas por ventana deslizante | `app/utils/quota.py` + `app/core/rate_limits.py` | Automatización de escrituras, export, acciones sensibles y registro |
| Captcha (Turnstile) | `app/services/captcha.py` | Bots en endpoints **sin autenticar**: registro y reenvío, login tras N fallos |
| Step-up de contraseña | `routes/users.py` | Sesión secuestrada: baja de cuenta y solicitud administrativa de recuperación |
| Eventos `LogLevel.SECURITY` | `app/services/security_events.py` | Auditoría con IP y user-agent |
| Cabeceras + límite de payload | `app/middleware/security_headers.py` | Sniffing, framing, cache, cuerpos absurdos |
| CSP del frontend | `frontend/vercel.json` | Donde de verdad se ejecuta JavaScript |

**Por qué captcha solo sin autenticar**: un captcha responde "¿es un humano?".
En una operación ya autenticada el atacante realista no es un bot anónimo sino
alguien con la sesión robada, y ese resolvería el captcha. Ahí lo que corta el
ataque es volver a pedir la contraseña (step-up), no un desafío visual.

## Tiers de cuota

Se declaran a nivel de router (`APIRouter(dependencies=[...])`) y **la
dependencia ignora GET/HEAD/OPTIONS**: eso es lo que permite ponerla en todo el
router sin tocar las lecturas — crítico, porque `transactionsStore` y
`recurringStore` paginan en lotes de 500 y disparan ráfagas de GET al arrancar.

| Tier | Default | Aplica a |
|---|---|---|
| `WRITE` | 120/60 s | CRUD de dominio (categorías, wallets, reglas, metas, notificaciones, transacciones, recurrentes, usuarios) |
| `SENSITIVE` | 5/300 s | cambio de contraseña, baja de cuenta y las 4 rutas de admin |
| `EXPORT` | 5/600 s | `GET /transactions/export` (único GET que consume) |
| `SYSTEM` | 20/60 s | `POST /recurring-transactions/execute-pending` |
| `PUBLIC` | 3/3600 s | `POST /users/register`, por **IP** |
| `EMAIL_VERIFICATION` | 10/600 s | Confirmación y reenvío de correo, y canje de recuperación, por **IP** |

Cuando coexisten tier de router y de endpoint se consumen **dos** buckets
independientes: manda el más estricto. Es intencional.

`execute-pending` va en un router aparte (`system_router`) precisamente para
**no** heredar `WRITE`: el frontend lo dispara en cada login, y compartir bucket
convertiría abrir varias pestañas en un DoS auto-infligido.

## Limitación aceptada: estado en memoria

Tanto el limiter del login como las cuotas viven en la memoria del proceso. Se
pierden cuando Render duerme el servicio y se duplican mientras conviven dos
procesos en un deploy solapado. Es el mismo compromiso que ya estaba aceptado
para el login. Migrar a Redis tocaría solo `QuotaLimiter`; la interfaz
(`consume`/`peek`/`reset`/`clear`) no cambiaría.

## La IP no es de fiar

Los eventos y la cuota pública usan `request.client.host`. Detrás de un proxy
su valor depende de la configuración de Uvicorn y del tratamiento de
`X-Forwarded-For` en el proxy. El cambio local que propone
`--forwarded-allow-ips=*` queda pendiente de revisión con la topología
definitiva. El login aplica el backoff por cuenta y el registro combina
Turnstile con la cuota por IP.

## Decisiones tomadas

1. **Fail-open en login, fail-closed en registro y reenvío** cuando Cloudflare no
   responde. Nadie puede quedarse fuera de su propio dinero por la caída de un
   tercero; nadie se muere por no poder registrarse diez minutos.
2. **`captcha_required` viaja en el cuerpo del 401 del login**, no en un
   endpoint `GET /auth/login-challenge`. Menos superficie, y un endpoint
   tendría que responder idéntico para correos inexistentes para no filtrar qué
   cuentas están registradas.
3. **Step-up de contraseña, no captcha**, en las operaciones autenticadas
   sensibles.
4. **Cuotas de partida holgadas** (120 escrituras/min es ~20× el pico de una
   persona). Se bajan con datos reales, no al revés.
5. **Mínimo de contraseña 8 → 10**, más lista negra corta y rechazo de
   contraseñas que contengan el nombre o el correo. Solo afecta a contraseñas
   **nuevas**: el login no valida fortaleza, así que nadie pierde el acceso.
6. **Toasts con duración variable**; los de rate limit duran 8 s (un "espera 15
   minutos" que se va en 4 s no lo lee nadie).

## Verificación de correo en el registro

Registro y reenvío devuelven la misma aceptación para solicitudes válidas
aunque la dirección ya esté registrada o el reenvío no corresponda. El envío
se intenta después de responder. El token aleatorio vence a los 30 minutos,
se guarda como hash y se consume con la creación de la cuenta. La página
recibe el token en el fragmento y lo envía por POST cuando la persona elige sus
datos de acceso. Las cuentas anteriores conservan su acceso. Las cuentas
desactivadas siguen sujetas al estado `is_active`.

El transporte de archivos se usa en desarrollo y CI. Resend se habilita por
configuración con una clave de envío exclusiva del backend. Los fallos de
entrega se registran sin el destinatario, el token ni el cuerpo de respuesta
del proveedor. La verificación del alta habilita la recuperación por correo.

## Recuperación de cuentas

La solicitud requiere una sesión de administrador, su propia contraseña y la
cuota `SENSITIVE`. El correo se envía al buzón verificado durante el registro
usando el transporte y el origen de frontend configurados para verificación.
En la respuesta de Administración, el `202` confirma que el transporte aceptó
el correo. Un envío fallido conserva el enlace anterior hasta su caducidad.

El enlace vence a los 30 minutos, lleva el token en el fragmento y solo se
persiste su hash. El canje se limita por IP y una única transacción consume el
token, aplica la política de contraseña, revoca los refresh tokens e invalida los
JWT de acceso anteriores. El canje también limpia el bloqueo temporal por
intentos de inicio de sesión en el proceso que lo atiende. Los roles y el estado
de activación se conservan. La solicitud y el canje quedan auditados sin incluir
el enlace ni la contraseña.

Las cuentas sin verificación registrada, incluidas las anteriores a la migración
`81f04fd10c77`, mantienen su inicio de sesión. El cambio del correo en el perfil
invalida la verificación y los enlaces pendientes. Para preparar un administrador
elegible, completa el registro por correo y promueve la cuenta existente con
`python -m app.scripts.seed_admin <correo>`.

## Riesgos conocidos y aceptados

- **Los tokens siguen en `localStorage`**, expuestos a XSS. El arreglo correcto
  (cookies `httpOnly` + `SameSite` + CSRF) reescribe todo el flujo de auth de
  front y back y no cabía en este lote. La mitigación real de esta tanda es la
  CSP del frontend.
- **Usuarios tras un mismo NAT comparten la cuota pública** del registro. Con
  3/hora es improbable, pero real.

## Pendiente de hacer a mano

### 1. CSP del frontend — rellenar el host del API

`frontend/vercel.json` lleva `connect-src 'self' https://TU-API.onrender.com`.
**Hay que sustituir ese host por el real del servicio de Render.**

La cabecera se despliega como `Content-Security-Policy-Report-Only` a
propósito: una CSP mal puesta rompe la app entera en producción, y en
Report-Only el navegador registra las violaciones en consola sin bloquear nada.
Recorrer Dashboard, Goals (Recharts), Wallets, Admin y Settings con la consola
abierta y solo entonces renombrar la clave a `Content-Security-Policy`.

`style-src 'unsafe-inline'` es necesario: Recharts y Tailwind v4 inyectan
estilos en línea. `font-src`/`style-src` cubren el `<link>` de Google Fonts de
`index.html`.

### 2. Variables de entorno del backend (Render o AWS)

La imagen es la misma en cualquier proveedor; solo cambian estas variables.
`PORT` lo define Render; en otro caso se usa 8000.

```
ENVIRONMENT=production
JWT_SECRET_KEY=<openssl rand -hex 32>
# Se acepta la URL tal como la entrega el proveedor. En Neon, usar la conexion
# directa (sin "-pooler"): la API ya tiene su propio pool y Alembic la necesita.
DATABASE_URL=postgresql://usuario:clave@host/base?sslmode=require
CORS_ALLOWED_ORIGINS=https://<frontend>
# Opcional, para los previews de Vercel. Anclarlo siempre al proyecto.
CORS_ALLOWED_ORIGIN_REGEX=^https://<proyecto>-[a-z0-9-]+\.vercel\.app$

# IPs o rangos CIDR del proxy, separados por comas. NO usar "*": permitiria
# falsificar la IP y saltarse las cuotas publicas. Sin definirla, todos los
# visitantes comparten la IP del proxy y, con ella, la cuota de registro.
FORWARDED_ALLOW_IPS=<rango del proxy>

EMAIL_PROVIDER=resend
RESEND_API_KEY=<clave>
EMAIL_FROM=<remitente verificado>
EMAIL_VERIFICATION_FRONTEND_ORIGIN=https://<frontend>

# Cuotas (opcionales; formato "limite/segundos")
RATE_LIMIT_ENABLED=true
RATE_LIMIT_WRITE=120/60
RATE_LIMIT_SENSITIVE=5/300
RATE_LIMIT_EXPORT=5/600
RATE_LIMIT_SYSTEM=20/60
RATE_LIMIT_PUBLIC_REGISTER=3/3600
RATE_LIMIT_EMAIL_VERIFICATION=10/600
MAX_REQUEST_BYTES=262144

# Captcha (apagado por defecto). Con CAPTCHA_ENABLED=true y sin secret,
# la app NO arranca en produccion: es un error de configuracion, no un
# no-op silencioso.
CAPTCHA_ENABLED=true
TURNSTILE_SECRET_KEY=<secret de Cloudflare>
CAPTCHA_LOGIN_FAILURE_THRESHOLD=2

# Sesion: 14 dias en vez de 30 (el refresh token rota en cada uso)
REFRESH_TOKEN_EXPIRE_DAYS=14

# TrustedHostMiddleware: solo se registra en produccion Y si esto trae algo.
# Dejarlo vacio hasta comprobar con que Host llega el health check de Render.
ALLOWED_HOSTS=
```

En Vercel: `VITE_TURNSTILE_SITE_KEY` con la site key pública (ver
`frontend/.env.example`).

### 3. Migraciones

`backend/start.sh` ejecuta `alembic upgrade head` antes de abrir el puerto; si
falla, la API no arranca. Con varias instancias, migrar en un paso previo para
que no compitan al arrancar.

Las migraciones recientes, en orden, son:

- `b7f1c9d2a4e0` — `logs.ip` / `logs.user_agent`.
- `c3e8a5b71d94` — valores nuevos del ENUM `notificationtype`.
- `d5a7e2f9b103` — retirada de `users.avatar_key`.
- `67a9df5306ba` — solicitudes de verificación de correo pendientes.

La segunda merece atención: `ALTER TYPE ... ADD VALUE` no tiene inversa, así
que el `downgrade()` recrea el tipo desde cero (renombrar → crear el viejo →
recastear la columna → borrar el renombrado) y borra las filas que usen los
valores nuevos. Sin eso, el round-trip `downgrade base` / `upgrade head` del CI
se pone rojo. Probar en local contra el mismo Postgres 15 del CI antes de subir.

### 4. Verificación end-to-end tras el deploy

1. `curl -sI https://<api>/` → cabeceras de seguridad presentes, HSTS incluido.
2. Bucle de `curl -X POST` con token válido hasta el 429; comprobar
   `Retry-After` y que un segundo usuario sigue pasando.
3. `GET /transactions/export` seis veces → 429 en la sexta.
4. Registro desde la UI con la site key real: widget visible, submit bloqueado
   sin resolver; cuatro registros desde la misma IP → 429 con el toast correcto.
5. Login con 3 contraseñas malas → aparece el captcha; a los 5 → 429.
6. DevTools recorriendo la app buscando violaciones de CSP (en Report-Only).
7. Confirmar que un login real deja un `Log` con la IP verdadera (valida
   `FORWARDED_ALLOW_IPS`): `GET /logs/security` con una cuenta de admin.

## Mantenimiento

- `python -m app.scripts.purge_logs --months 6 --apply` poda la tabla `logs`.
  Los eventos SECURITY la hacen crecer mucho más rápido que antes, y
  `hard_delete_user_admin` borra logs fila a fila desde Python.
- El CI corre `pip-audit` y `npm audit --omit=dev`, y falla si hay avisos.
