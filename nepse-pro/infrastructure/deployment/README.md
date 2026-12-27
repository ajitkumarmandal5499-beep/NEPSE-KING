# NEPSE PRO — Deployment Guide

## 1. Local Docker Compose Deployment

```bash
cd nepse-pro
cp .env.example .env
# Edit .env with strong POSTGRES_PASSWORD and JWT_SECRET_KEY values
docker compose up --build
```

Services started:
- PostgreSQL 16 on `localhost:5432` (initialized with `backend/migrations/0001_initial_schema.sql`)
- Redis 7 on `localhost:6379`
- FastAPI API & WebSocket server on `http://localhost:8000` (OpenAPI docs at `/docs`)
- Next.js Web Client on `http://localhost:3001`
- Nginx reverse proxy on `http://localhost:80`

## 2. Database Migrations (Alembic)

```bash
cd nepse-pro/backend
alembic upgrade head
```

## 3. Running Backend Tests

```bash
cd nepse-pro/backend
pytest -v
```

## 4. Flutter Mobile App

```bash
cd nepse-pro/mobile/flutter_app
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8000
```

## 5. Production Security & Compliance Checklist
- Store `JWT_SECRET_KEY`, `POSTGRES_PASSWORD`, `NEPSE_DATA_PROVIDER_API_KEY`, and `GEMINI_API_KEY` in a secret manager — never in source control.
- Connect only licensed NEPSE/CDSC or authorized commercial market data providers.
- Enable HTTPS/TLS termination at your ingress/load balancer and restrict `CORS_ORIGINS`.
- Keep real order execution disabled unless formally approved with a licensed broker integration.
- Never collect or store MeroShare or TMS credentials.
