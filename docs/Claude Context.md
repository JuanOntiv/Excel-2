# Claude Context File — Finanzas Project

This file exists so that a future Claude session (or this one, resumed later) can get up to speed quickly without re-deriving decisions already made. It's written for an AI assistant picking up development work, not for a human contributor (see `PROJECT_GUIDE.md` for that).

## What this project is

A full-stack personal finance manager. Success criteria: a deployed, production-quality app. Backend was built first and is functionally complete; frontend was built section-by-section afterward, **never guess field names or endpoint shapes; ask for the actual model/route file first.** This was violated once early on (assumed `email` instead of `mail`, assumed `/auth/me` instead of `/users/me`) and cost a wasted round-trip. Don't repeat that.

## Stack

- **Backend**: FastAPI, SQLModel, PostgreSQL, Alembic, Docker Compose, bcrypt (direct, not via `passlib` — compatibility issues with modern bcrypt), JWT via PyJWT (access + refresh, refresh tokens stored as SHA-256 hashes, rotated on use), `openpyxl` (server-side XLSX generation for the transactions export)
- **Frontend**: React + TypeScript + Vite, Tailwind CSS **v4** (not v3 — this matters, see below), Zustand (in-memory store layer for all entity data — see gotcha #13), Context API (auth, theme, toast, confirm, notifications), Recharts, React Router, Axios
- **Docker-first**: everything runs via `docker compose`; migrations run via `docker compose exec backend alembic ...` from the host.

## Critical gotchas (things that will bite you if forgotten)

1. **Tailwind v4, not v3.** No `tailwind.config.js` content array, no `postcss.config.js`. Setup is `@tailwindcss/vite` plugin in `vite.config.ts` + `@import "tailwindcss";` in `index.css`. Dark mode requires the explicit line `@custom-variant dark (&:where(.dark, .dark *));` in `index.css` — without it, Tailwind follows OS `prefers-color-scheme` instead of the `.dark` class the app's `ThemeContext` toggles. This already caused a real bug (everything went black because dark mode was OS-driven, not app-driven).

2. **Login is form-encoded, not JSON.** `POST /auth/login` uses `OAuth2PasswordRequestForm` (FastAPI/Swagger convention), so the frontend must send `application/x-www-form-urlencoded` with fields `username` (holds the email) and `password`. See `src/api/auth.tsx`.

3. **User id is a UUID (string), not a number.** All entity IDs across the app are UUIDs.

4. **The user's email field is `mail`, not `email`.** Ties into `User`, `TokenResponse`, login body, etc.

5. **User profile endpoint is `GET /users/me`, not `/auth/me`.** Registration is `POST /users/register`, not `/auth/register`, and it only takes `{mail}`: the account is created later by `POST /users/verify-email` (see gotcha #21).

6. **The wallet "default" concept is resolved — it's a real row, not purely implicit.** `create_default_wallet()` (`app/services/wallets.py`) runs once when the emailed registration link is confirmed (`services/email_verification.py`) and materializes an actual `Wallet` row (name "General", `is_default=True`). `GET /wallets` returns it alongside custom wallets; `Wallets.tsx` renders it first, as the large dark card, with no delete button, and no rules panel (rules don't apply to it — it's not rule-assignable, it's just "everything"). Its balance is still computed on the fly from transactions, never cached on the row. Only one `is_default=True` row should ever exist per user — don't add a second path that creates one.

7. **Category visibility (`is_hidden`) is NOT a column on `Category`.** It lives in a separate `UserCategoryPreference` table (`user_category_preferences`), keyed by `(user_id, category_id)`, because `Category` rows can be **global** (`user_id = null`, shared across all users) — putting `is_hidden` directly on `Category` would hide it for every user at once. This was caught and fixed before it shipped; don't reintroduce it. Same table also holds `color` (per-user custom color for a category, including global ones). It also holds `icon` (a key from the catalog in `frontend/src/utils/categoryIcon.ts`; `null` = the default by name for global categories, the initial otherwise). The backend only checks the key's shape, so adding icons is a frontend-only change. Never rename or remove a key without migrating stored values.

8. **Visibility (`is_hidden`) vs. deletion (`is_active`) are different concerns, and only apply to different scopes:**
   - `is_active` on `Category`/`Transaction`/`Wallet`/etc. = real soft-delete, only possible on rows the user *owns* (not global categories).
   - `is_hidden` (via `UserCategoryPreference`) = per-user visibility toggle, possible on **any** visible category including global ones, because it doesn't touch the category itself.

9. **Recurring transactions have their own domain vocabulary**, distinct from regular transactions — don't reuse `pages/Movements.tsx` patterns for them:
   - `status`: active / paused / cancelled (cancel = soft business state, distinct from `is_active` hard soft-delete)
   - `auto_execute`: if true, `POST /recurring-transactions/execute-pending` (called automatically on login, see `AuthContext.login`) creates the actual `Transaction` once `next_execution` is due. If false, it sits in "pending confirmation" (`GET /recurring-transactions/pending-confirmation/list`) until the user confirms **or skips that specific date** via `POST /{id}/resolve-pending` (`{due_date, skip}`). A `due_date` that no longer matches `next_execution` returns 409, so a stale tab can't resolve the wrong date. `POST /{id}/execute` remains the separate "execute now" action.
   - Editing type/frequency/start_date on an existing recurring transaction is currently **disabled** in the frontend form — changing those mid-flight raises unresolved questions about how `next_execution` should be recalculated. If asked to enable this, get an explicit decision on that recalculation behavior first.

10. **Wallet rules (`WalletRule`) are polymorphic by `rule_type`.** Only the fields relevant to the chosen `rule_type` (`Category`, `TransactionType`, `Keyword`, `DateRange`, `AmountRange`) are populated; the rest stay null. The frontend form switches visible fields based on `rule_type` and disables changing `rule_type` on an existing rule (same reasoning as #9 — mixing stale fields from a different rule_type is a footgun). The backend validates this server-side in `_validate_rule_fields`.

11. **Currency formatting is centralized** in `src/utils/date.tsx` (`formatCurrency`), currently hardcoded to `MXN`. If this needs to change or become configurable, this is the only place to touch.
    - **Calendar dates use the helpers in the same file**: `todayKey()`, `formatDateKey()`, `parseDateOnly()`, `formatDateOnly()`. Never use `toISOString()` for "today" nor `new Date("YYYY-MM-DD")` for display: both go through UTC and shift the day in Mexico. The API returns transaction and goal dates **with** a time (`...T00:00:00`) and recurring dates without one, so slice to 10 characters before feeding an `<input type="date">`.
    - **On the backend, `core/config.py` sets the process timezone from `APP_TIMEZONE`** (default `America/Mexico_City`), so `date.today()` and naive `datetime.now()` match the user's day regardless of the server. Token expiry uses explicit UTC. Anything new that needs "today" must run after `app.core.config` is imported.

12. **In FastAPI/Starlette, a static path and a dynamic `{param}` path at the same segment depth are matched in registration order, not by specificity.** `router.get("/{transaction_id}")` will happily swallow a request to `/summary` or `/export` if it's registered first — Starlette doesn't backtrack to try a later, better-matching route. `GET /transactions/summary` was already registered after `GET /transactions/{transaction_id}` before this was noticed; when the export endpoint was added (`GET /transactions/export`), it was deliberately placed *before* `/{transaction_id}` to avoid the same trap. Any new static sub-route under an existing resource router must go above the `{id}` routes, not below.

13. **All entity data flows through an in-memory Zustand store layer (`src/store/`). Do not add a direct API call in a component.** Added 2026-07-30 to stop the same data being refetched by every view (entering Income used to cost 3 requests, switching period 2 more, switching to Expenses 3 more — all identical data).
    - Five stores: `transactionsStore`, `categoriesStore`, `walletsStore`, `goalsStore`, `recurringStore` (the last added 2026-08-03). Each exposes `bootstrap()` (idempotent — safe to call on every mount), `refresh()`, `reset()`, and CRUD methods that mutate the in-memory copy instead of refetching.
    - `AppShell` calls all five `bootstrap()`s on mount; `AuthContext.logout` calls all five `reset()`s. **Adding a sixth store means touching both places** — miss the reset and the next user in the same browser session sees the previous user's data.
    - **In memory only.** No `localStorage`/`sessionStorage`/HTTP cache — a page reload refetches everything. This was a deliberate call by Juan (simplicity over persistence); don't add persistence without asking.
    - `transactionsStore` loads in batches of 500 and exposes `status: "partial"` while later batches are still arriving. **Anything that computes a total must wait for `"ready"`**, not `"partial"` — a total over a partial set looks exactly like a correct total. `useMovements` and `useMonthOverview` gate on this; copy that pattern.
    - **«Puedes gastar» needs two stores.** It is the balance up to today minus the expenses still due before the month ends (every pending date of each active recurrence, overdue ones included, plus movements dated in the future). `store/monthSelectors.ts` computes it with pure functions and `useMonthOverview` returns `data` only when `transactionsStore` **and** `recurringStore` are both `"ready"`; anything that shows it, or `payments`, must wait for both stores to be `ready`: `useMonthOverview` does this, and `pages/Recurring.tsx` checks it itself. `advanceDate` there replicates `_advance_date` from the backend: change both together.
    - Read via the hooks (`useCategories`, `useWallets`, `useMovements`, `useMonthOverview`) and the pure selectors in `store/`, not by subscribing to raw store state in every component.

14. **The in-memory cache goes stale on server-side cascades, and it fails silently. Three known cascades — look for more before adding a mutation.**
    - **Wallet rules → transaction assignments.** Creating/editing a rule runs `recalculate_assignments_for_rule`, which rewrites `transaction_wallets` for **every** transaction the user owns; deleting runs `remove_assignments_for_rule`. None of that touches the transaction rows themselves, so nothing signals the frontend. `WalletRulesPanel` therefore calls `useTransactionsStore.getState().refresh()` after every rule mutation. This was a real shipped bug: WalletDetail showed the wrong movements until a page reload.
    - **Transactions → goal progress/status.** Writing a transaction changes every goal's computed progress and its `can_close` flag. It does **not** change the goal's status (see gotcha #15). `transactionsStore`'s create/update/remove call `useGoalsStore.getState().revalidate()` (a silent refetch that doesn't flash a loading state).
    - **Recurring execution → transactions (→ goals).** `POST /recurring-transactions/{id}/execute` and `POST /execute-pending` (plus `POST /{id}/resolve-pending` when not skipping) all run `execute_one` (`services/recurring_transactions.py`), which inserts a real `Transaction`, runs `assign_wallets_for_transaction`, and advances `next_execution`; `execute-pending` additionally runs `flag_expired_goals`. `recurringStore.executeNow` and `resolvePending` (unless skipping) therefore refresh transactions and revalidate goals. `AuthContext.login` does the same after `executePending()` resolves, but **only when `executed > 0`**, and it `await`s `bootstrap()` before `refresh()`: transactions load in batches, and two concurrent loads can interleave their `set`s and duplicate rows. This was a real (unreported) bug for months — confirming a pending recurrence left the new movement invisible until a page reload.
    - The general rule: if a backend write has effects **beyond the row being written**, the store holding those other rows must be invalidated explicitly. Grep the service layer for what a route calls before assuming a mutation is local.

15. **Goal progress is computed server-side and must stay there.** `GET /goals/` returns it inline (`GoalProgressRead`, a superset of `GoalRead`) — previously the frontend chained a `GET /goals/{id}/progress` per goal, an N+1 of round-trips. It is tempting to recompute progress in the browser from the transactions store (all the inputs are now available, including `wallet_ids`), and this was explicitly considered and rejected: the semantics in `services/goals.py` (`is_on_track` per `goal_type`, the wallet/category scoping) also drive closing and notifications, so a client-side copy would drift and report wrong numbers without ever erroring. Keep one source of truth.
    - **Reaching a target no longer closes a goal.** `evaluate_goal_completions` was removed on purpose; don't reintroduce it. The server returns `can_close` (target reached, or limit exceeded for `expense_limit`), the UI shows a persistent notice, and the user closes it with `POST /goals/{id}/close` or leaves it open. The endpoint rechecks progress and returns 409 if it can't be closed.
    - The only automatic close is `flag_expired_goals`, once `end_date` has passed. It runs from `execute-pending` (login) and from `python -m app.scripts.run_scheduled_finances`, which is meant for an external cron that is not configured yet.

16. **`TransactionRead` has two wallet fields and they mean different things.** `wallet_id` = the **manual** assignment only (pre-fills the edit form). `wallet_ids` = **every** associated wallet, manual + rule-derived — this is what `GET /transactions?wallet_id=` actually matches on server-side, so it's the one client-side wallet filtering must use (`byWallet` in `store/selectors.ts`). Filtering the cache by `wallet_id` would silently drop every rule-assigned transaction.

17. **Branding: the name lives in `src/brand.ts`, the logo is an inline SVG drawn twice. Added 2026-08-02, redesigned 2026-12-25.** The app name used to be a `const APP_NAME` copy-pasted into Sidebar, Landing, Login and Register, plus a hardcoded `<title>` in `index.html` — five places to edit for a rename.
    - **`src/brand.ts` holds `APP_NAME` and nothing else, and must stay free of imports.** It is loaded by `vite.config.ts`, which runs in Node outside the app bundle: a single `import` of React, a `.png`, or anything browser-specific breaks the Vite config, not just a component.
    - **The `<title>` is injected at build time**, not set from React. `index.html` contains the literal `%APP_NAME%` and `brandHtmlPlugin` in `vite.config.ts` substitutes it via `transformIndexHtml` (which runs in dev *and* build). Chosen over `document.title` so the name is in the served HTML — no flash of a stale title, and crawlers/link previews that never execute the bundle still see it. Don't "simplify" this into a `useEffect`.
    - **`src/components/brand/Logo.tsx` exposes `<Logo>` (three growing coin stacks, inline SVG, for small sizes), `<LogoArt>` (the detailed version, decorative, for large `bg-hero` surfaces) and `<Wordmark>` (the name in lowercase).** There is no image file. `public/favicon.svg` repeats the `<Logo>` drawing by hand, without the dark square, so a change to one must be copied to the other. Bump `?v=` in `index.html` when it changes, or browsers keep the old icon.
    - **One font family for everything: Plus Jakarta Sans**, via the Google Fonts `<link>` in `index.html`. `--font-display` and `--font-brand` remain as aliases of `--font-sans`.

18. **Rate limiting: hay DOS sistemas y no se mezclan.** `app/utils/rate_limit.py` (`RateLimiter`) modela **backoff por fallos consecutivos** y solo lo usa el login. `app/utils/quota.py` (`QuotaLimiter`) cuenta **peticiones en una ventana deslizante** y es lo que usan las cuotas de escritura. Fusionarlos rompería `register_failure`/`reset` y sus tests.
    - Las cuotas se declaran como **dependencia de FastAPI a nivel de router** (`app/core/rate_limits.py`), no como middleware: un middleware no sabe qué ruta se va a ejecutar ni tiene acceso a `current_user`.
    - **La dependencia ignora GET/HEAD/OPTIONS.** Eso es lo único que hace seguro ponerla en todo el router: `transactionsStore`/`recurringStore` paginan en lotes de 500 y disparan ráfagas de GET al arrancar. Nunca añadir un tier de lectura global sin revisar esos bucles. La única excepción declarada es `GET /transactions/export` (`count_safe_methods=True`).
    - `POST /recurring-transactions/execute-pending` vive en un **router aparte** (`system_router`) para NO heredar el tier `WRITE`: se dispara en cada login, y compartir bucket haría que abrir varias pestañas fuese un DoS auto-infligido. Igual pasa con `POST /users/register`, que va en `users.public_router` porque `rate_limit` depende de `get_current_user` y el registro no tiene sesión. **Ambos se incluyen en `main.py` ANTES del router autenticado** (gotcha #12).
    - El estado vive en memoria del proceso: se pierde cuando Render duerme y se duplica en deploys solapados. Aceptado, igual que ya lo estaba para el login.

19. **El captcha (Turnstile) solo va donde NO hay sesión, y viaja por cabecera.** Registro siempre; login solo tras `CAPTCHA_LOGIN_FAILURE_THRESHOLD` fallos sobre esa cuenta. En operaciones **autenticadas** sensibles no hay captcha sino **step-up de contraseña** (`DELETE /users/me` y `POST /users/{id}/account-recovery` la exigen): frente a una sesión secuestrada, el atacante resolvería el captcha pero no conoce la contraseña.
    - El token va en `X-Captcha-Token` porque `/auth/login` es form-encoded (`OAuth2PasswordRequestForm`, y hay que conservar el botón Authorize de Swagger) y `UserCreate` se comparte con validación y respuesta. Coste: no sale en el body de OpenAPI, está documentado en los docstrings.
    - **Los tokens de Turnstile son de un solo uso**: tras un submit fallido hay que resetear el widget (`resetSignal` en `CaptchaWidget.tsx`) o el siguiente intento se rechaza por duplicado. Es el error clásico de integración.
    - Fail-**open** en login (una caída de Cloudflare no puede dejar a nadie fuera de su dinero), fail-**closed** en registro.
    - `POST /auth/login` devuelve `{"detail": ..., "captcha_required": bool}` en el 401 mediante `JSONResponse` (no `raise HTTPException`, que anidaría el campo bajo `detail`). Se eligió frente a un `GET /auth/login-challenge`, que tendría que responder idéntico para correos inexistentes para no filtrar qué cuentas existen.

20. **La política de contraseña ya no es solo composición.** `validate_password_strength(password, *, context=(...))` valida además el límite de 72 bytes de bcrypt (antes lo lanzaba `hash_password` y salía como **500** en el registro público), una lista negra corta normalizada (`Password123!` → `password`) y que la contraseña no contenga el nombre ni el correo. Mínimo 10 caracteres, no 8. **Solo afecta a contraseñas nuevas** (el login nunca valida fortaleza). Los formularios del frontend muestran `response.data.detail` en vez de un mensaje propio, porque un 400 ya no significa siempre "correo duplicado" / "contraseña actual incorrecta". Los seeds usan `Prueba#2026x` porque `Demo1234!` incumple varias reglas a la vez.

21. **Verificación de correo y recuperación de cuentas: enlaces de un solo uso, nunca contraseñas fijadas por un admin.**
    - `POST /users/{id}/reset-password` **ya no existe**. Administración solicita un enlace con `POST /users/{id}/account-recovery` (exige su propia contraseña) y el titular elige la contraseña en `/recover-account` (`POST /auth/recover-account`). Admite cuentas inactivas y de otros administradores, y no reactiva la cuenta.
    - Solo funciona con `User.email_verified = True`; si no, 409. Todas las cuentas anteriores a la migración `81f04fd10c77` quedan en `False`. Cambiar el correo del perfil lo vuelve `False` e invalida el enlace pendiente.
    - `User.recovery_version` va dentro del JWT de acceso y `get_current_user` la compara: por eso el canje invalida también los access tokens ya emitidos, no solo los refresh. `create_access_token` exige pasarla.
    - Los tokens viajan en el **fragmento** de la URL (`#token=`), vencen a los 30 minutos y en BD solo se guarda su hash. No los pases a query string ni a logs.
    - `services/email_delivery.py` elige transporte con `EMAIL_PROVIDER`: `outbox` (archivos `.eml` en `EMAIL_TEST_OUTBOX`, desactivado en producción) o `resend` (`RESEND_API_KEY` + `EMAIL_FROM`). Sin proveedor configurado, el registro responde 503. La entrega real con Resend sigue sin probarse.

22. **Notificaciones de movimientos y fallos.** Crear, editar o eliminar un movimiento genera un aviso mediante `notify_transaction`, en la **misma transacción de BD** que la escritura; por eso `assign_wallets_for_transaction` se llama ahí con `commit=False`. Las ediciones sin cambios no avisan. Los fallos automáticos avisan una vez por recurrencia y fecha: la deduplicación vive en `RecurringFailureNotice`, no en la notificación, para que descartarla no la haga reaparecer. Un `NotificationType` nuevo exige migración del ENUM, el tipo en `types/index.ts` y su entrada en `TYPE_META` (`NotificationBell.tsx`).

23. **Los hooks de contexto se importan de `context/*ContextValue.ts`** (`useAuth`, `useTheme`, `useToast`, `useConfirm`, `useNotifications`); los `*Context.tsx` solo exportan el provider y tipos. Igual con `components/transactions/transactionFilters.ts` (la lógica) frente a `components/movements/MovementFilters.tsx`. Es lo que exige `react-refresh`, y el lint bloquea el CI.

## Known backend bugs found & fixed during frontend integration

- `TransactionCreate.categoty_id` (typo) vs. route using `trx_in.category_id` → fixed to `category_id` in the model.
- CORS was completely unconfigured → added `CORSMiddleware` in `main.py`.
- Docker Compose mapped port 3000 but Vite defaults to 5173 → resolved by pinning Vite's `server.port` to 3000 to match the existing compose file, rather than changing the compose file.
- `update_my_profile` set `current_user.password_hash` but the model's real column is `password` → fixed (per Juan, already applied).
- No endpoint existed to compute income/expense totals → added `GET /transactions/summary`.
- No way to filter transactions by `type` → added `type` query param to `GET /transactions`.
- `GET /transactions/summary` was itself a victim of gotcha #12 above: it got registered *below* `GET /transactions/{transaction_id}`, so every call 422'd (FastAPI tried to parse `"summary"` as a UUID) until the Dashboard was wired to actually call it (2026-07-20) and the bug surfaced. Fixed by moving `/summary` above `/{transaction_id}` in `routes/transactions.py`. Lesson: a static route existing "in the codebase" isn't proof it's reachable — verify with a real request, since it can be added in the wrong position and sit unused/untested for a while before something finally calls it.
- `GET /transactions` had **no `ORDER BY`** at all, so `skip`/`limit` paged over an arbitrary Postgres ordering: "the 500 most recent" was not expressible, and paging could repeat or skip rows. Surfaced when the store layer needed batched loading (2026-07-30). Fixed with `.order_by(Transaction.date.desc(), Transaction.id.desc())` — the tiebreaker on `id` is what makes paging stable, not just the date.
- `GET /recurring-transactions/` had the same missing-`ORDER BY` problem as `GET /transactions` (and a default `limit=100`), which mattered once `recurringStore` started paging it. Fixed 2026-08-03 with `.order_by(created_at.desc(), id.desc())`; verified with `skip/limit` pages that no row repeats or disappears.
- `GET /goals/` returned bare `GoalRead`, forcing a `GET /goals/{id}/progress` per goal. Changed to return `GoalProgressRead` inline (2026-07-30). See gotcha #15.
- **Login rate limiting was keyed by `request.client.host`, which behind a proxy is the same IP for everyone** — so 5 failed attempts by one person locked out *every* user. Surfaced only after deploying (in local dev each client has a distinct IP). Fixed 2026-08-02: the key is now the normalized submitted email (`_login_key()` in `routes/auth.py`), and `RateLimiter` was rewritten from a sliding window to **progressive backoff** (1 min → 5 min → 15 min, capped; strikes forgotten after 1h without failures; env: `LOGIN_MAX_ATTEMPTS`, `LOGIN_LOCKOUT_LADDER_SECONDS`, `LOGIN_STRIKE_DECAY_SECONDS`). Two things that must not be "simplified" away: failures on **non-existent** emails still count (otherwise 401-vs-429 leaks which emails are registered), and the limiter key is normalized (`strip().lower()`) so case variations can't dodge a lockout. The accepted trade-off is that someone who knows your email can lock you out temporarily. No IP-based second layer was added on purpose — it would need real client IPs first (`FORWARDED_ALLOW_IPS`, set per provider).
- **A session could be killed by a network blip, and a revoked account could keep one alive — opposite failures, both fixed 2026-08-02.** Four separate holes, all in the same flow:
  - `api/client.tsx` treated **any** refresh failure as "session expired" and wiped the tokens. The backend runs on Render's free tier, which sleeps the service, so a cold start (timeout/5xx) routinely logged people out mid-session. Now only a 401/403 *from `/auth/refresh`* — or having no refresh token at all — counts as definitive; transient failures propagate as normal errors and the next 401 retries.
  - `POST /auth/refresh` only validated the token row, never `user.is_active`. A deactivated user kept minting access tokens for up to 30 days; since `get_current_user` *does* reject inactive users, the frontend landed in a limbo (401 on everything → refresh OK → 401 again → rejected silently, never redirected). The refresh now loads the user, and on inactive revokes the whole token family and 401s with the **same generic detail** (distinguishing it would leak that the account exists but is suspended). The interceptor also force-logs-out on a second 401 after a successful refresh — safe because admin routes answer 403, not 401.
  - Neither deactivation path (`DELETE /users/me`, `DELETE /users/{id}/deactivate`) nor `POST /users/me/change-password` called `revoke_all_user_tokens` — only the admin password reset (since replaced by recovery links, gotcha #21) did. All three do now. Changing your own password therefore kills your *current* session too (deliberate: the use case is "someone got into my account"), so `Settings.tsx` logs out and redirects to `/login?session=password_changed` instead of leaving a session that starts failing 15 minutes later.
  - Refresh tokens rotate, so two tabs refreshing at once sent the same token: one won, the other got a 401 on an already-revoked token and died. `client.tsx` now serializes refreshes across tabs with `navigator.locks`; a tab that finds the stored refresh token changed while it waited reuses the access token the other tab left instead of rotating again.
- **Session lifetime is 14 days (`REFRESH_TOKEN_EXPIRE_DAYS`, bajado desde 30) and there is no idle timeout** — the login page used to claim "expiró por inactividad", which was simply false. Text now says the session is no longer valid. If real idle expiry is ever wanted, it has to be built; don't assume it exists.

## Tests and CI

- Backend: integration tests in `ci/` against a real PostgreSQL. The suite truncates tables and drops the schema, so point `DATABASE_URL` only at a disposable database.
- Frontend: Vitest + Testing Library in `frontend/tests/` (`npm test`).
- `.github/workflows/ci.yml` runs three jobs on every push and PR: backend tests, Alembic upgrade/check/downgrade round-trip, and frontend tests + lint + build. `pip-audit` and `npm audit --omit=dev` are blocking. There is no CD: nothing deploys automatically.

## Deployment

> **Decision 2026-12-23:** the current Vercel/Render deployment is ignored and will be deleted (merging to `main` still updates it until then). AWS is a temporary test only; the final home is Vercel + Render + Neon, kept easy to move to AWS. See "Cómo retomar" in `docs/TODO.md`.

- **One provider-neutral backend image; differences live only in env vars** (listed in `docs/SECURITY.md`). `backend/start.sh` runs `alembic upgrade head`, then Uvicorn on `PORT`. The image sets `RUN_CREATE_ALL_ON_STARTUP=false`. `utils/database_url.py` must stay free of app imports: Alembic runs without `JWT_SECRET_KEY`.
- **Frontend calls must match the route exactly, trailing slash included** (`/transactions/`, not `/transactions`). Otherwise FastAPI answers 307, and behind a proxy that does not send a trusted `X-Forwarded-Proto` the redirect points to `http://` and the browser blocks it.
- `docker/caddy/Caddyfile` is only for the AWS test (`docs/AWS.md`); keep its headers in step with `frontend/vercel.json`.
- **Never set `FORWARDED_ALLOW_IPS=*`**: clients could spoof their IP and dodge the public quotas.
- **Frontend on Vercel, backend on Render.** The frontend is a client-routed SPA, so Vercel needs `frontend/vercel.json` rewriting every path to `/index.html` — the Vite preset does **not** add that fallback on its own. Without it every deep link 404s (`/login`, `/dashboard`), which also broke the session-expiry redirect, since `handleSessionExpired()` navigates hard rather than through React Router. The file must live in whatever directory Vercel has set as **Root Directory**.
- CORS origins are no longer hardcoded in `main.py`: `CORS_ALLOWED_ORIGINS` (comma-separated) plus `CORS_ALLOWED_ORIGIN_REGEX` in `core/config.py`, so Render env vars can change them without a code edit. Defaults allow only localhost. The optional regex is for Vercel preview deploys, which get a fresh subdomain per branch/commit — anchor it to the project name; `.*\.vercel\.app` would open the API to anything hosted on Vercel.

## Endpoints that exist but the frontend no longer calls

Deliberately kept as valid API surface, not dead code to delete — but don't assume a change to them is exercised by the UI:
- `GET /transactions/summary` — superseded by `summarize()` in `store/selectors.ts`, which computes the same four numbers from the in-memory store. The equivalence is exact, not approximate (both scope to `user_id + is_active` with no type/wallet filter); it was verified across 10 users × 3 date ranges with zero discrepancies before the switch.
- `GET /goals/{id}/progress` — superseded by the inline progress on `GET /goals/`.
- `GET /recurring-transactions/pending-confirmation/list` — superseded by `pendingConfirmation()` in `store/selectors.ts` (2026-08-03). Same predicate as the route (`is_active && status=active && !auto_execute && next_execution <= today`), verified against the live endpoint on a mixed set (paused / cancelled / auto_execute / future). One deliberate difference: "today" is the **browser's** local date, not the server's `date.today()`, so on the day boundary across time zones the banner can be off by a day. Accepted — it only decides what is *shown*; the server still decides what actually executes.

## Color system

Black and lime with wine and gold (redesign spec: `docs/superpowers/specs/2026-12-25-rediseno-finsy-design.md`). No pink, no flowers, no pastel cards. The values are CSS variables in `:root` and `.dark` in `src/index.css`, exposed to Tailwind with `@theme inline`, so `bg-card` needs no `dark:` variant:
- `canvas` (page), `card` (cards, sidebar, dialogs), `ink` (text), `muted` (secondary text), `line` (borders), `field` (input borders), `chip` and `track`
- `hero` (dark highlight surface), `lime`, `wine`, `gold` — colored surfaces, used through `<Card tone>`; `on-accent` is the black text on lime and gold
- `income`, `danger` — semantic states; `chart`, `series-in`, `series-out`, `bar` — graphs
- `sun` (orange), `moon` (purple) — only the theme icon (`components/common/ThemeIcon.tsx`). Theme changes open in a circle from the pressed control: call `toggleTheme(element)`; `utils/themeReveal.ts` does the rest
- Radii: `rounded-card` (28 px, 26 on phones), `rounded-control` (16), `rounded-chip` (12)

Rules that are easy to break: lime and gold are never text on white; wine is neither an error color nor a graph color on dark; on a lime card the colors are the same in both themes. The focus ring changes on colored surfaces (`@layer base` in `index.css`). Use these tokens, not raw `gray-*`/`white`/`black`, and the pieces in `components/ui/`.

## Frontend architecture map — where to look for what

```
src/
├── api/                  # One file per backend resource (all .tsx, not .ts). Axios calls only, no business logic.
│   ├── client.tsx          # Axios instance + JWT interceptor (attach token, auto-refresh on 401, aviso global de 429)
│   ├── notify.ts           # Puente interceptor -> toasts (setErrorNotifier) + helpers de Retry-After. Ver <ApiErrorBridge/> en App.tsx
│   ├── captcha.ts          # Cabecera X-Captcha-Token + site key. Ver components/CaptchaWidget.tsx y gotcha #19
│   ├── auth.tsx            # login (form-encoded!), refresh, logout, register, resend/confirm verification, recoverAccount
│   ├── users.tsx           # profile update, password change, logout-all, account deactivation
│   ├── admin.tsx           # is_admin-only: list/deactivate/reactivate users, request an account recovery link
│   ├── categories.tsx       # CRUD + /preferences endpoint (hide/color/icon)
│   ├── transactions.tsx     # CRUD, filtered by type/category/wallet/date; exportTransactions() downloads CSV/XLSX blobs from GET /transactions/export
│   ├── recurring.tsx        # CRUD + pause/resume/execute/resolve-pending/execute-pending
│   ├── wallets.tsx          # CRUD
│   ├── walletRules.tsx      # CRUD, polymorphic payload by rule_type
│   └── goals.tsx            # CRUD + close/cancel; listGoals() returns progress inline (current_amount/percentage/is_on_track/can_close), computed server-side
├── store/                # Zustand, in-memory only. THE data layer — components read from here, not from api/. See gotchas #13–15.
│   ├── transactionsStore.ts  # batched load (500/page), status idle|loading|partial|ready|error; CRUD mutates in place + invalidates goals
│   ├── categoriesStore.ts    # always holds the superset (include_hidden=true); consumers filter !is_hidden client-side
│   ├── walletsStore.ts       # plain list; WalletDetail resolves a single wallet out of it instead of GET /wallets/{id}
│   ├── goalsStore.ts         # goals WITH server-computed progress; revalidate() = silent refetch for cross-store invalidation
│   ├── recurringStore.ts     # recurrencias; carga en lotes de 500 (sin estado "partial"), executeNow()/resolvePending() invalidan transacciones+metas
│   ├── selectors.ts          # pure filters over the arrays: byType, byWallet (uses wallet_ids!), byPeriod, summarize,
│   │                           pendingConfirmation (recurrentes que esperan confirmación — reemplaza un endpoint)
│   └── monthSelectors.ts     # cálculos del mes y «Puedes gastar»; funciones puras, «hoy» llega como argumento. Ver gotcha #13
├── context/                # UI concerns only — no entity data lives here (that's store/)
│   ├── AuthContext.tsx     # user, login, logout, refreshUser — fires executePending() on login, reset()s every store on logout
│   ├── ThemeContext.tsx    # light/dark toggle, persisted to localStorage + <html class="dark">
│   └── ToastContext / ConfirmContext / NotificationContext / NewMovementContext (abre el formulario desde cualquier pantalla)
│                             (each has a *ContextValue.ts sibling holding the hook — import from there, gotcha #23)
├── hooks/                  # Thin read-only views over store/ — none of these fetch anymore
│   ├── useMovements.ts             # by type and wallet: period slice, previous period and full history
│   ├── useMonthOverview.ts         # the month for the home screen; data only when both stores are ready
│   ├── useCategories.tsx / useWallets.tsx / useRecurring.tsx  # store reads; useCategories(includeHidden) filters client-side
│   ├── useIsMobile.ts              # media query, not data
│   ├── usePages.ts                 # corta una lista en páginas; se usa con ui/Pager
│   └── useSelectedWallet.tsx       # localStorage-backed UI preference, not data
├── components/
│   ├── ui/                 # Card, Button, Field, Dialog, ProgressBar, Segmented, Pager, Skeleton, EmptyState, ErrorState, PageHeader, Toaster,
│   │                         Select, DateField + Calendar, Popover (portal flotante de ambos). En pantallas táctiles (hooks/useIsTouch)
│   │                         pintan el control nativo; fuera de ui/ no se usa <select> ni <input type="date">:
│   │                         Select / DateField van dentro de ui/Field; valor "AAAA-MM-DD"; required es solo aria, el formulario valida (dateError.ts).
│   │                         En pruebas, elegir opción con tests/selectOption.ts
│   ├── layout/             # Sidebar (icon rail on tablet, full on desktop), BottomNav + MobileHeader + MovementsTabs (phone),
│   │                         AccountMenu, AppShell, AuthLayout, navItems.ts
│   ├── home/               # the cards of the home screen (pages/Dashboard.tsx)
│   ├── movements/          # summary, filters and the list grouped by day; used by Movements and WalletDetail
│   ├── transactions/       # TransactionFormModal + transactionFilters.ts
│   ├── charts/             # TimeBarChart, CategoryBars, ChartTooltip
│   ├── categories/         # CategoryFormModal, CategoryMark (icon or initial on the category color), IconPicker, IconDialog (icon catalog in utils/categoryIcon.ts)
│   ├── recurring/          # RecurringList, UpcomingPayments, PendingConfirmationBanner, RecurringFormModal
│   ├── wallets/            # WalletFormModal, WalletRuleFormModal, WalletRulesPanel, WalletSummary, describeRule.ts
│   ├── goals/              # GoalItem, GoalFormModal, goalView.ts (state and caption, shared with the home card)
│   ├── admin/              # AccountRecoveryModal
│   ├── brand/              # Logo.tsx (<Logo> = the SVG, <LogoArt> = detailed version, <Wordmark> = the app name). See gotcha #17.
│   └── CaptchaWidget.tsx   # Turnstile por <script> + render explícito, sin dependencia npm. Sin site key devuelve null (dev/CI).
├── pages/                  # One per route; most are thin wrappers around the components above. Includes
│                             Admin.tsx (behind AdminRoute), Goals.tsx, Register.tsx (also serves
│                             /resend-verification, /verify-email and /recover-account through its `mode` prop), NotFound.tsx (catch-all "*" route).
├── routes/
│   ├── ProtectedRoute.tsx  # Redirects to /login if not authenticated
│   ├── PublicOnlyRoute.tsx # Redirects away from /login,/register if already authenticated
│   └── AdminRoute.tsx      # Redirects/blocks unless current_user.is_admin
├── types/index.ts          # All shared TS interfaces/types — check here first before assuming a field name
├── brand.ts                # APP_NAME, single source of truth. Deliberately import-free — vite.config.ts loads it. See gotcha #17.
└── utils/date.tsx          # Date range helpers + formatCurrency (MXN, centralized)
```

**Routes** (`App.tsx`): public `/`, `/login`, `/register`, `/resend-verification`, `/verify-email`, `/recover-account`; with session `/dashboard` (Inicio), `/movements`, `/recurring`, `/categories`, `/wallets`, `/wallets/:walletId`, `/goals`, `/history`, `/settings`, `/admin`. `/income` and `/expenses` only redirect to `/movements?type=…`. On phones `/recurring` and `/categories` are tabs of Movimientos.

**Key reusability decision**: income and expenses are one screen, `pages/Movements.tsx`, filtered by `?type=` — do not split it again. Recurring and Wallets have their own components; they have different domain concerns (see gotchas #9–10). UI text is Spanish, using «tú»: «Movimientos», «Entró», «Salió», «Recurrentes», «Registrar ahora».

**Layering rule**: `components/` and `pages/` → `hooks/` + `store/` → `api/`.

The store layer covers **five** resources: transactions, categories, wallets, goals, recurring. For those, a component importing from `api/` directly is a bug — it bypasses the cache and reintroduces the duplicate-fetching the stores exist to kill. Everything else still calls `api/` directly and that's correct, because it has no store: `walletRules`, `logs`, `admin`, `users`, `auth`. Two deliberate exceptions inside the covered five: `exportTransactions`, which streams a file to disk rather than holding state (direct call from `Movements` and `WalletDetail`), and `executePending`, which is a login-time side effect rather than a read (called from `AuthContext`, which then syncs the stores itself).

## Things that are known-incomplete or intentionally deferred

See `TODO.md` for the full, current list — don't assume anything below is still accurate without checking that file first, since it will be updated over time and this context file may not be.
