# SAJAG AI — Agentic Disaster Response Platform

**Sajag AI** is an automated emergency reporting and response coordination platform for Nepal.

> **A person reports a disaster. The system understands the emergency, detects their location, identifies the nearest relevant authorities, and automatically notifies them.**

---

## Architecture & Agentic Workflow

1. **Simple Citizen Intake (`/`)**: Reporter describes the emergency by text or voice (Nepali, Romanized Nepali, or English), grants browser location access, and presses **Send Emergency Alert**.
2. **Controlled Backend Agent (`app/agents/disaster_response_agent.py`)**:
   - `validate_location`: Validates browser GPS coordinates and accuracy (or manual location fallback without inventing coordinates).
   - `analyze_report`: Calls Gemini (`google-genai`) to detect language, translate to English while preserving original text, classify disaster type (`flood`, `landslide`, `earthquake`, `fire`, `other`), extract trapped/affected/injured/road-blockage signals, and estimate preliminary urgency. Preserves the original report even if Gemini fails.
   - `create_incident`: Persists the incident in PostgreSQL (with SQLite fallback for isolated tests), using idempotency keys and duplicate detection to avoid duplicate alerts.
   - `find_nearest_authorities`: Matches verified, active organizations by incident type, role suitability, service radius, availability, and Haversine distance.
   - `notify_authorities`: Sends SMS via the configured provider (`demo` or `twilio`) with email/dashboard fallback and retry-safe audit logging in `notifications` and `agent_action_logs`.
3. **Responder Portal (`/dashboard`, `/incidents/[id]`, `/authorities`)**: Protected by responder bearer authentication (`POST /api/auth/login`), showing live incidents, Leaflet/OpenStreetMap map, notification delivery states, agent decision logs, human corrections, and acknowledgement actions.

---

## Quick Start

### 1. Backend

```powershell
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 0.0.0.0 --port 8000
```

Run automated tests:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest tests -v
```

### 2. Frontend

```powershell
cd frontend
npm run dev
```

Open `http://localhost:3000`.

---

## Configuration

- **Gemini**: Set `GEMINI_API_KEY` and `GEMINI_MODEL` (e.g., `gemini-2.5-flash`) in `backend/.env`.
- **PostgreSQL**: Set `DATABASE_URL=postgresql+psycopg://user:password@localhost:5432/sajag_ai` in `backend/.env` (URL-encode special password characters like `@` as `%40`).
- **SMS**: Keep `SMS_PROVIDER=demo` and `DEMO_MODE=true` for simulated alerts, or configure `SMS_PROVIDER=twilio`, `SMS_API_KEY`, `SMS_API_SECRET`, `SMS_SENDER_ID`, and `DEMO_TEST_PHONE`.
- **Verified Authorities**: Seeded demo records are clearly marked `[DEMO DATA]` with fictional `+977-9800000xxx` test numbers. Real verified Nepalese organizations can be added via `/authorities` (`POST /api/authorities`).
