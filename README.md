# RouteWave — Autonomous AI Field Operations & Site Dispatch

> **Your Operations. Intelligently Connected.**

RouteWave is an autonomous tool-using AI agent platform for field operations, outdoor events, technician scheduling, and site dispatch. It combines **OpenRouter LLM function calling**, **Open-Meteo weather intelligence**, **OSRM road routing**, **OpenStreetMap Nominatim geocoding**, **SQLite + SQLAlchemy persistence**, a **deterministic backend decision engine**, and a **real-time Tool Call Inspector**.

---

## Key Features

- **Autonomous AI Dispatch Agent (`/dispatch`)**: Understands natural-language requests, extracts location/date/time/crew requirements, asks concise clarification questions when details are missing, dynamically invokes tools via OpenRouter function calling, validates all inputs/outputs with Pydantic, evaluates operational feasibility with deterministic backend policies, and requests explicit manager approval before confirming assignments.
- **Tool Call Inspector (`/inspector`)**: Persists every real backend tool execution (`geocode_location`, `get_weather`, `calculate_route`, `check_availability`, `find_alternative_slots`, `evaluate_dispatch_feasibility`, `create_assignment`, `approve_assignment`, `update_assignment_status`) in SQLite with execution ID, duration (ms), status (`Running`, `Success`, `Warning`, `Failed`), retry counts, and expandable JSON payloads. Never generates fake execution traces.
- **Deterministic Decision Engine**: Evaluates weather thresholds, travel duration + buffer, worker capacity, and double-booking conflicts into `FEASIBLE`, `FEASIBLE_WITH_WARNING`, `NEEDS_REVIEW`, `RESCHEDULE_RECOMMENDED`, `NOT_FEASIBLE`, or `INSUFFICIENT_DATA` with transparent `HIGH`/`MEDIUM`/`LOW` confidence ratings.
- **Complete Operations UI**:
  - **Overview**: KPI metrics, depot weather, assignment distribution chart, interactive Leaflet operations map, recent assignments, and recent tool activity.
  - **Live Operations**: Filterable operational monitor by date, location, and status.
  - **Route Planner**: Nominatim address search + OSRM route calculation with GeoJSON route visualization and traffic disclaimers.
  - **Workforce**: Technician directory, skill tags, availability, add/edit forms, and per-worker assignment history.
  - **Assignments**: Full lifecycle (`Draft`, `Pending Approval`, `Confirmed`, `In Progress`, `Completed`, `Rescheduled`, `Cancelled`), overlap protection, confirmation dialogs, and audit history.
  - **Notifications**: Weather alerts, conflicts, route failures, approval requests, and read/unread controls.
  - **Settings**: Model configuration, depot coordinates, travel buffer, weather safety thresholds, and dark/light theme toggle (secret keys remain backend-only).
  - **Demonstration Mode**: Three end-to-end scenarios (*Successful Dispatch*, *Weather Warning*, *Workforce Conflict*) clearly labelled `DEMO DATA`.

---

## Project Structure

```text
routewave/
├── assets/
│   ├── routewave-logo.svg
│   ├── routewave-logo-light.svg
│   └── routewave-icon.svg
├── backend/
│   ├── app/
│   │   ├── api/               # FastAPI REST routers
│   │   ├── tools/             # weather.py (Open-Meteo), routing.py (OSRM/Nominatim), scheduling.py (SQLite)
│   │   ├── agent.py           # OpenRouter multi-step tool-calling loop
│   │   ├── config.py          # Typed pydantic-settings configuration
│   │   ├── database.py        # SQLAlchemy engine & SQLite WAL/FK setup
│   │   ├── decision_engine.py # Deterministic feasibility & confidence rules
│   │   ├── inspector.py       # Real tool execution tracer
│   │   ├── main.py            # FastAPI entrypoint
│   │   ├── models.py          # SQLAlchemy ORM tables
│   │   ├── schemas.py         # Strict Pydantic v2 schemas
│   │   ├── security.py        # Redaction & untrusted data sanitization
│   │   └── seed.py            # Explicit DEMO DATA seed initializer
│   ├── tests/                 # Pytest unit & integration suite
│   └── requirements.txt
├── frontend/
│   ├── public/favicon.svg
│   ├── src/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── pages/
│   │   ├── services/api.ts
│   │   ├── types/index.ts
│   │   └── __tests__/
│   └── package.json
├── scripts/
│   ├── start-backend.bat
│   ├── start-frontend.bat
│   └── start-all.bat
├── .env.example
├── .github/
│   └── workflows/             # Backend and frontend CI checks
└── README.md
```

---

## Windows Setup & Running Locally

### Prerequisites
- **Python 3.11+** (tested on Python 3.12)
- **Node.js 20+** and **npm**

### 1. Configure Environment Variables (OpenRouter API Key)
1. Copy `.env.example` to `.env` in the `routewave/` root directory:
   ```cmd
   copy .env.example .env
   ```
2. Open `.env` and insert your OpenRouter API key:
   ```env
   OPENROUTER_API_KEY=sk-or-v1-your-actual-key-here
   OPENROUTER_MODEL=openai/gpt-4o-mini
   ```
   > **Note:** If `OPENROUTER_API_KEY` is omitted, RouteWave will **not** crash. It shows a clear setup notice in AI Dispatch while keeping Weather, Route Planner, Workforce, Assignments, Tool Call Inspector, and Demonstration Mode scenarios fully operational.

### 2. Install & Run Backend (FastAPI + SQLite)
```cmd
cd backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
- Swagger API Docs: `http://127.0.0.1:8000/docs`
- Health Check: `http://127.0.0.1:8000/api/health`

### 3. Install & Run Frontend (React + Vite)
In a second terminal:
```cmd
cd frontend
npm install
npm run dev
```
- Open the app at: `http://localhost:5173`

### One-Click Windows Launchers
You can also double-click `scripts\start-all.bat` to launch both servers in separate Command Prompt windows.

---

## GitHub & Local Data

- Copy `.env.example` to `.env` for local configuration. Never commit `.env` or paste API keys into issues, pull requests, or logs.
- The local SQLite database and its journal files are runtime data and are excluded from Git. A fresh clone creates its own database when the backend starts.
- `frontend/package-lock.json` is committed so frontend installs and CI use the locked dependency tree.
- GitHub Actions runs the backend tests and frontend build/tests on pushes and pull requests.

To publish this project, create a GitHub repository and push the project from your local Git client. Review the staged file list before the first push to confirm `.env`, local databases, and generated files are excluded.

---

## Running Tests

### Backend Tests (Pytest)
```cmd
backend\.venv\Scripts\python.exe -m pytest backend\tests -v
```

### Frontend Build & Tests (TypeScript + Vite + Vitest)
```cmd
cd frontend
npm run build
npm test
```

---

## Core REST Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Service, DB, and OpenRouter readiness check |
| `POST` | `/api/agent/chat` | Run OpenRouter multi-step tool-calling agent |
| `POST` | `/api/weather` | Query Open-Meteo forecast & log to Inspector |
| `POST` | `/api/routes` | Calculate OSRM route & geometry |
| `POST` | `/api/routes/geocode` | Geocode address via OpenStreetMap Nominatim |
| `GET` / `POST` | `/api/workers` | List or create field technicians |
| `PATCH` | `/api/workers/{id}` | Update worker profile or availability |
| `GET` / `POST` | `/api/assignments` | List or create assignments with overlap checks |
| `PATCH` | `/api/assignments/{id}` | Update/reschedule/transition assignment status |
| `POST` | `/api/assignments/{id}/approve` | Explicitly approve & confirm assignment |
| `GET` | `/api/tool-logs` | Retrieve persisted Tool Call Inspector traces |
| `GET` | `/api/dashboard/stats` | Aggregated metrics & recent activity |
| `GET` | `/api/notifications` | Operational alerts & unread feed |
| `GET` / `PUT` | `/api/settings` | Non-secret platform & safety policy config |
| `POST` | `/api/demo/run/{scenario_id}` | Run `successful_dispatch`, `weather_warning`, or `workforce_conflict` |
