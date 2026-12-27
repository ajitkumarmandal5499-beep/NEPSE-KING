# NEPSE PRO Monorepo

Complete multi-stack Nepal Stock Market Intelligence, Portfolio Management & Research Platform structured across:

- `mobile/flutter_app/` — Flutter 3 mobile application (Material 3 dark navy theme)
- `web/nextjs/` — Next.js App Router web application & admin dashboard
- `backend/` — FastAPI backend, SQLAlchemy 2.0 models (28 tables), Pydantic schemas, JWT/scrypt RBAC security, market data adapter, analytics/fees, signal engine, Redis caching, WebSockets, Alembic migrations & pytest tests
- `infrastructure/` — Dockerfiles, Nginx reverse proxy & deployment guide
- `docker-compose.yml` — Multi-container stack orchestration

## Compliance & Data Integrity
- Simulated fixture data is explicitly tagged `SIMULATED` until licensed provider env vars (`NEPSE_DATA_PROVIDER_URL`, `NEPSE_DATA_PROVIDER_API_KEY`) are configured.
- Research signals and AI summaries never promise returns or constitute investment advice.
- Never collect or store MeroShare or TMS passwords.
