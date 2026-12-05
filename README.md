# Finanzas — Personal Finance Manager

A full-stack personal finance management application. Track income, expenses, recurring transactions, and organize your money into custom wallets with automatic rule-based assignment.


## Features
 
- **Authentication** — JWT-based auth with access + refresh tokens, secure password hashing
- **Dashboard** — Monthly overview of income, expenses, and balance at a glance
- **Income & Expenses** — Full CRUD with monthly trend charts, category breakdown (pie chart), paginated history, highest/lowest transaction highlights, and CSV/Excel export scoped to the active period and category filter
- **Categories** — Global (shared) and personal categories, with per-user preferences to hide categories or assign custom colors without affecting other users
- **Recurring Transactions** — Automate regular income/expenses (daily, weekly, biweekly, monthly, yearly) with optional auto-execution or manual confirmation
- **Wallets** — Organize transactions into custom groupings, either manually or automatically via rules (by category, transaction type, keyword, date range, or amount range)
- **Dark mode** — Full light/dark theme support
- **Responsive design** — Collapsible sidebar on desktop, bottom navigation on mobile

# Tech Stack
 
**Backend**
- FastAPI + SQLModel + PostgreSQL
- Alembic for migrations
- Docker Compose for local development
- JWT authentication (access + refresh, with refresh token rotation and SHA-256 hashing)
- bcrypt for password hashing
- openpyxl for Excel (XLSX) export
**Frontend**
- React + TypeScript + Vite
- Tailwind CSS v4
- Zustand (transaction state) + Context API (auth, theme)
- Recharts for data visualization
- React Router + Axios (with automatic token refresh)


## Getting Started
 
### Prerequisites
- Docker and Docker Compose
### Setup
 
1. Clone the repository:
```bash
   git clone <repo-url>
   cd <repo-name>
```
 
2. Create the local configuration and edit it:
```bash
   cp .env.example .env
   openssl rand -hex 32
```
   Paste the generated value into `JWT_SECRET_KEY` in `.env`. Replace the example PostgreSQL password in both `POSTGRES_PASSWORD` and `DATABASE_URL` with the same local password. If it contains URL-special characters, URL-encode them in `DATABASE_URL`. These settings are for local development only; keep `.env` private. Compose reads it for container variables and the explicit `--env-file` below supplies healthcheck interpolation.
3. Start all services:
```bash
   docker compose --env-file .env -f docker/docker-compose.yml up --build
```
 
4. Seed the global categories (recommended, so new accounts have categories to work with right away):
```bash
   docker compose --env-file .env -f docker/docker-compose.yml exec backend python -m app.scripts.seed_categories
```
 
5. Open the app:
   - Frontend: [http://localhost:3000](http://localhost:3000)
   - Backend API docs (Swagger): [http://localhost:8000/docs](http://localhost:8000/docs)

The backend applies Alembic migrations on startup. Registration requires email verification: the example writes `.eml` files to `/tmp` inside the backend container. List them with `docker compose --env-file .env -f docker/docker-compose.yml exec backend ls -lt /tmp` and inspect the relevant message with `docker compose --env-file .env -f docker/docker-compose.yml exec backend cat /tmp/MESSAGE.eml` (replace `MESSAGE.eml` with its filename); open its verification link in the browser. This outbox is temporary and is not a production email service. For actual delivery, configure the email provider as described in `docs/SECURITY.md`. Frontend settings are optional: copy `frontend/.env.example` to `frontend/.env` when overriding the API URL or enabling Turnstile.
## Project Structure
 
```
├── backend/          # FastAPI application (models, routes, services, migrations)
├── frontend/          # React + TypeScript application
└── docker/            # Docker Compose and Dockerfiles
```
 
## Running Tests

 
## License
