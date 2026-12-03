# Nepal AI Travel Companion — Next.js + Django + PostgreSQL/PostGIS Stack

This folder contains the complete, production-structured **Next.js (App Router) + Django REST Framework + PostgreSQL/PostGIS** version of **Nepal AI Travel Companion**, preserving the exact same UI, design system, 9 views, Leaflet map, cost/time estimator, and offline trail vault.

## Stack Overview
- **Frontend (`/frontend`)**: Next.js 15 App Router, React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Leaflet/OpenStreetMap, IndexedDB offline vault, PWA manifest.
- **Backend (`/backend`)**: Python 3.12, Django 5.1, Django REST Framework, SimpleJWT auth, role-based & object-level permissions, `/api/v1/*` endpoints, pluggable Ollama (`qwen3:4b`) / Gemini AI service, Open-Meteo live weather.
- **Database**: PostgreSQL 16 with PostGIS (`postgis/postgis:16-3.4`) spatial `PointField` coordinates and seeded Nepal destinations, businesses, reviews, and road condition reports.

---

## Quick Start with Docker Compose

1. **(Optional) Start Ollama locally for `qwen3:4b`**
   ```bash
   ollama pull qwen3:4b
   ollama serve
   ```
   Or export `AI_PROVIDER=gemini` and `GEMINI_API_KEY=your_key` to use Gemini instead.

2. **Launch PostgreSQL/PostGIS, Django API, and Next.js Frontend**
   ```bash
   cd next-django-postgres
   docker compose up --build
   ```
   - **Next.js UI**: `http://localhost:3000`
   - **Django REST API**: `http://localhost:8000/api/v1/health/`
   - **PostgreSQL/PostGIS**: `localhost:5432`

3. **Create an Administrator Account**
   ```bash
   docker compose exec backend python manage.py createsuperuser
   ```
   Or register via the UI (`/Account`) and promote a user in Django Admin (`http://localhost:8000/admin/`) by setting their `UserProfile.role` to `admin`.

---

## Running Without Docker (Local Development)

### 1. PostgreSQL + PostGIS
Create a database named `nepal_travel` with the PostGIS extension enabled:
```sql
CREATE DATABASE nepal_travel;
\c nepal_travel
CREATE EXTENSION IF NOT EXISTS postgis;
```

### 2. Django Backend
```bash
cd next-django-postgres/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py seed_nepal
python manage.py runserver 8000
```

Run backend tests:
```bash
python manage.py test travel
```

### 3. Next.js Frontend
```bash
cd next-django-postgres/frontend
npm install
DJANGO_API_URL=http://localhost:8000 npm run dev
```
Open `http://localhost:3000`. Next.js automatically proxies `/api/v1/*` requests to Django at `DJANGO_API_URL`.
