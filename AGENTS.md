# Instrucciones para agentes — Finanzas

## Contexto y fuentes de verdad

Aplicación de finanzas personales con backend FastAPI/SQLModel, PostgreSQL y
Alembic; frontend React/TypeScript, Vite, Tailwind CSS v4 y Zustand.

- Lee los archivos afectados antes de editar. Comprueba contratos en modelos,
  rutas, clientes API y `frontend/src/types/index.ts`; no supongas nombres de
  campos, endpoints ni formas de respuesta.
- Consulta `docs/Claude Context.md` (también accesible mediante `CLAUDE.md`) para
  decisiones de arquitectura, `docs/Project Guide.md` para la guía general y
  `docs/TODO.md` para pendientes. Contrasta el contexto histórico con el código
  actual antes de reutilizarlo.
- Mantén los cambios enfocados y respeta el trabajo existente del usuario.
  No reviertas cambios ajenos ni incluyas refactors sin relación con la tarea.

## Organización y estilo

- Backend en `backend/app/`: endpoints en `routes/`, persistencia en `models/`,
  lógica reutilizable en `services/`, configuración y seguridad en `core/`,
  `auth/` y `middleware/`. Mantén las rutas delgadas. Migraciones en
  `backend/migrations/versions/`.
- Frontend en `frontend/src/`: vistas en `pages/`, UI reutilizable en
  `components/`, clientes HTTP en `api/`, datos en `store/`, hooks de lectura en
  `hooks/`, contextos de UI/autenticación en `context/` y helpers en `utils/`.
- Pruebas de integración en `ci/`, despliegue en `docker/` y documentación en
  `docs/`.
- Sigue el estilo local: Python con cuatro espacios y `snake_case`; componentes
  React y archivos de vistas con `PascalCase`; valores, hooks y funciones
  TypeScript con `camelCase`.

## Comandos de desarrollo y validación

Ejecuta desde la raíz, salvo indicación explícita:

- `docker compose -f docker/docker-compose.yml up --build`: inicia PostgreSQL,
  API en el puerto 8000 y Vite en el 3000; el backend aplica migraciones al
  arrancar.
- `docker compose -f docker/docker-compose.yml exec backend alembic upgrade head`:
  aplica las migraciones dentro del contenedor del backend.
- `npm --prefix frontend run dev`: inicia Vite fuera de Docker.
- `npm --prefix frontend run build`: comprueba TypeScript y genera el build.
- `npm --prefix frontend run lint`: ejecuta ESLint; úsalo antes de entregar
  cambios de frontend, junto con el build.
- Instala `backend/requirements.txt` y `ci/requirements-test.txt` antes de correr
  `DATABASE_URL="<URL de PostgreSQL dedicada a finanzas_test>" pytest ci -v`.
  Sustituye el marcador por una URL local de pruebas; nunca uses producción.

La suite usa PostgreSQL real, trunca tablas y elimina el esquema al terminar.
No la ejecutes contra una base con datos que deban conservarse ni la sustituyas
por SQLite. Añade o actualiza `ci/test_<feature>.py` con funciones
`test_<behavior>` para cambios de autorización, validación, persistencia,
endpoints o migraciones. Ejecuta las comprobaciones pertinentes y comunica
cuáles pasaron y cuáles no se pudieron ejecutar.

## Contratos y reglas de dominio

- Los IDs de entidades son UUID, representados como strings en TypeScript.
  El correo del usuario se llama `mail`.
- Login: `POST /auth/login` con `application/x-www-form-urlencoded`, campos
  `username` (correo) y `password`. Perfil: `GET /users/me`. Registro:
  `POST /users/register`.
- Registra rutas estáticas como `/summary` y `/export` antes de rutas dinámicas
  `/{id}` al mismo nivel. Verifica su accesibilidad al modificar routers.
- Conserva ordenación estable al paginar: transacciones por fecha e ID
  descendentes; recurrencias por fecha de creación e ID descendentes.
- La cartera predeterminada es una fila real llamada `General`, creada en el
  registro mediante `create_default_wallet()`. Debe existir una sola por usuario;
  representa todos sus movimientos, no admite reglas y su balance se calcula.
- `UserCategoryPreference` guarda `is_hidden` y `color` por usuario/categoría.
  No los conviertas en preferencias globales de `Category`: las categorías con
  `user_id = null` son compartidas. Distingue visibilidad de borrado lógico
  (`is_active`), reservado a recursos propios.
- En transacciones, `wallet_id` es la asignación manual; `wallet_ids` contiene
  todas las asociaciones, incluidas las derivadas de reglas. Filtra por cartera
  usando `wallet_ids`.
- El progreso de metas se calcula en el servidor y viene incluido en
  `GET /goals/` como `GoalProgressRead`. Reutilízalo sin duplicar esa lógica en
  el navegador ni añadir una petición de progreso por cada meta.
- Las recurrencias distinguen estados `active`, `paused` y `cancelled` del
  borrado lógico. `auto_execute` controla ejecución automática o confirmación
  manual. Antes de habilitar la edición de tipo, frecuencia o fecha inicial,
  acuerda cómo recalcular `next_execution`.
- Las reglas de cartera son polimórficas por `rule_type`: envía solo los campos
  pertinentes y conserva la validación del servidor. El formulario actual
  impide cambiar el tipo de una regla existente; no habilites el cambio sin
  resolver la limpieza de campos del tipo anterior.

## Estado del frontend y sincronización

La capa de datos sigue `components/pages → hooks/store → api` para transacciones,
categorías, carteras, metas y recurrencias.

- Reutiliza los cinco stores existentes y sus hooks/selectores. Para esos
  recursos, no añadas llamadas API directas desde componentes. Los recursos sin
  store (reglas de cartera, logs, admin, usuarios y auth) sí usan `api/`.
  Las exportaciones de archivos y `executePending()` durante el login son
  excepciones deliberadas.
- Mantén los datos de entidades en memoria. No añadas persistencia en
  `localStorage`, `sessionStorage` o caché HTTP sin acordarlo. Esta restricción
  no elimina las preferencias de UI ni el almacenamiento de sesión existentes.
- `AppShell` inicializa los stores con `bootstrap()` y `AuthContext.logout`
  ejecuta `reset()` en todos. Conecta cualquier store nuevo en ambos puntos
  para evitar datos de un usuario en la sesión del siguiente.
- Las transacciones se cargan en lotes de 500. Espera a `status === "ready"`
  para calcular totales; `partial` aún contiene datos incompletos.
- Revisa los efectos de cada escritura en los servicios e invalida los stores
  afectados: reglas de cartera refrescan transacciones; cambios de transacciones
  revalidan metas; ejecución de recurrencias refresca transacciones y metas.
- Tras `executePending()` en el login, sincroniza solo si hubo ejecuciones y
  espera al `bootstrap()` en curso antes de refrescar. Evita cargas concurrentes
  que puedan intercalar lotes y duplicar filas.
- El store de categorías conserva también las ocultas; los consumidores aplican
  el filtro de visibilidad.

## UI, estilos y marca

- Usa Tailwind v4 con `@tailwindcss/vite` y `@import "tailwindcss"` en
  `frontend/src/index.css`. Conserva
  `@custom-variant dark (&:where(.dark, .dark *));` para el tema por clase.
  No introduzcas configuración de Tailwind v3.
- Reutiliza los tokens semánticos del bloque `@theme`: `surface-*`, `ink-*`,
  `line-*`, `accent*`, `positive` y `negative`, en lugar de añadir grises,
  blancos o negros arbitrarios.
- Comparte `TransactionsView` entre ingresos y gastos. Conserva los formularios
  y flujos específicos de carteras y recurrencias.
- Centraliza importes en `frontend/src/utils/date.tsx`, función `formatCurrency`:
  actualmente usa formato decimal `es-MX` con símbolo `$` genérico.
- `frontend/src/brand.ts` define `APP_NAME` y debe permanecer sin imports:
  también lo carga Vite en Node. Conserva la sustitución de `%APP_NAME%` en el
  HTML durante dev/build. Reutiliza `Logo` y `Wordmark` de `components/brand/`;
  importa los assets de `src/` como módulos.

## Seguridad y configuración

- No incluyas `.env`, secretos, claves JWT ni URLs reales de bases de datos en
  commits o documentación. Usa los ejemplos de entorno disponibles.
- Lee `docs/SECURITY.md` antes de cambiar autenticación, captcha, CORS, cuotas,
  logging o cabeceras de seguridad. Conserva las comprobaciones de propietario
  y administrador en el backend.
- Mantén separados el backoff por fallos de login (`RateLimiter`) y las cuotas
  por ventana (`QuotaLimiter`). Las cuotas son dependencias de router; ignoran
  GET/HEAD/OPTIONS salvo exportaciones configuradas explícitamente. Conserva los
  routers separados de registro público y ejecución automática de recurrencias.
- Turnstile viaja en `X-Captcha-Token`; resetea el widget tras un submit fallido
  porque el token es de un solo uso. Conserva la política de permitir login ante
  una caída del proveedor y rechazar registro sin validación. Las operaciones
  autenticadas sensibles usan confirmación de contraseña.
- Reutiliza la política de contraseña existente: mínimo 10 caracteres, máximo
  72 bytes para bcrypt, composición, lista de contraseñas comunes y contexto de
  nombre/correo. Aplícala a contraseñas nuevas, no al login.
- Conserva rotación de refresh tokens, revocación en cambios sensibles y
  coordinación entre pestañas. Un timeout o error 5xx al refrescar no debe cerrar
  la sesión como si fuera un rechazo definitivo 401/403.
- Mantén CORS configurable con orígenes acotados y el fallback SPA de Vercel en
  `frontend/vercel.json` para enlaces directos a rutas internas.

## Commits y pull requests

Usa asuntos breves en imperativo, con scope si ayuda (por ejemplo,
`frontend: improve wallet filters`). Mantén commits pequeños y enfocados.
Las PR deben describir efectos visibles y cambios de API/base de datos, enlazar
issues si existen, indicar validaciones ejecutadas e incluir capturas cuando
haya cambios de UI. No declares pruebas exitosas si no se ejecutaron.
