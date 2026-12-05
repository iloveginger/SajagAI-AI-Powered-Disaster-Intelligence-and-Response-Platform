# SAJAG AI — AI-Powered Disaster Intelligence and Response Platform

> **See the danger. Understand the emergency. Coordinate the response.**

Sajag AI is a full-stack flood and landslide disaster reporting, triage, and emergency response coordination MVP built for Nepal during Google DevFest.

> **Disclaimer:** Sajag AI is an AI-assisted decision-support tool, **not** an official emergency authority. All AI-generated assessments are unverified recommendations that require human operator review. In real emergencies in Nepal, contact Nepal Police (`100`), Armed Police Force (`1114`), or NEOC (`1149`).

---

## Architecture

- **Frontend (`frontend/`)**: Next.js (App Router), TypeScript, Tailwind CSS, Lucide React, Google Maps JS API with automatic Leaflet/OpenStreetMap fallback.
- **Backend (`backend/`)**: Python, FastAPI, SQLAlchemy, Pydantic, `google-genai` SDK.
- **Database**: PostgreSQL primary (`DATABASE_URL=postgresql+psycopg://...`), with automatic SQLite fallback (`sqlite:///./sajag_local.db`) for zero-blocker local development.
- **AI**: Google Gemini Flash (`GEMINI_MODEL`, default `gemini-2.5-flash`) for:
  - Multimodal text + image incident analysis (English, Nepali Devanagari, Romanized Nepali, mixed)
  - Optional voice-to-text transcription and English translation (`POST /api/audio/transcribe`)
  - Database-grounded operational situation briefings (`POST /api/dashboard/situation-report`)

---

## Local Setup

### 1. Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Edit `backend/.env`:
- Set `GEMINI_API_KEY=<your-google-gemini-api-key>`
- Set `GEMINI_MODEL=gemini-2.5-flash` (or any Flash model enabled for your key)
- Set `DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/sajag_ai` (or keep `sqlite:///./sajag_local.db` for local fallback)

Start the backend:

```powershell
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 0.0.0.0 --port 8000
```

Optional: seed simulated demo incidents (clearly labeled `[SIMULATED DEMO]`):

```powershell
.\.venv\Scripts\python.exe scripts\seed_demo.py
```

Run automated backend tests:

```powershell
.\.venv\Scripts\python.exe -m pytest tests -v
```

### 2. Frontend Setup

```powershell
cd frontend
npm install
copy .env.example .env.local
```

Edit `frontend/.env.local`:
- `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000`
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=` (optional; if omitted or unavailable, Leaflet/OpenStreetMap activates automatically)

Start the frontend:

```powershell
npm run dev
```

Open `http://localhost:3000`.

---

## API Endpoints

- `GET /api/health` — Backend, DB backend, and Gemini configuration status
- `POST /api/incidents` — Multipart incident submission (text + optional image) + Gemini analysis
- `GET /api/incidents` — List/filter incidents (`incident_type`, `severity`, `status`, `search`)
- `GET /api/incidents/{id}` — Incident details + AI analysis + assignments
- `PATCH /api/incidents/{id}/verify` — Verify or reject an incident and set human-confirmed severity
- `PATCH /api/incidents/{id}/status` — Update workflow status (`pending`, `verified`, `assigned`, `resolved`, `rejected`)
- `POST /api/incidents/{id}/assign` — Assign a response team
- `GET /api/teams` & `POST /api/teams` — List and create response teams
- `GET /api/dashboard/stats` — Real database statistics
- `POST /api/dashboard/situation-report` — Database-grounded Gemini situation report
- `POST /api/audio/transcribe` — Voice speech-to-text + translation via Gemini audio input
