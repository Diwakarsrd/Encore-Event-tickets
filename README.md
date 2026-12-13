# Encore — Event Ticket Booking System

A full-stack event ticket booking SPA built for the Incubyte TDD assessment. Backend: FastAPI + SQLAlchemy + JWT. Frontend: React + Tailwind CSS. Database: PostgreSQL (Docker) or SQLite for a quick local start.

## Features
- JWT registration/login and user/admin roles.
- Admin-only event create/update/delete and seat additions.
- Upcoming event listing and search by name, venue, category, date and price.
- Booking with integer/availability validation, immutable booking-time total, and cancellation with seat restoration.
- Ownership checks, cancellation deadline, duplicate event-code protection, and conditional inventory updates to prevent overselling.
- OpenAPI docs at `/docs`.

## Requirements
Python 3.11+, Node.js 20+, npm. Docker Desktop is optional if using SQLite.

## Run locally (SQLite)
1. Backend: `cd backend`
2. Create venv: `py -3.11 -m venv .venv` then activate with ` .venv\Scripts\Activate.ps1` (PowerShell).
3. Install: `pip install -r requirements.txt`
4. Copy `.env.example` to `.env`; set a unique `JWT_SECRET`.
5. Start: `uvicorn app.main:app --reload` (API at http://localhost:8000).
6. Frontend in another terminal: `cd frontend && npm install && npm run dev`.
7. Open http://localhost:5173. Register a user and sign in.

SQLite is the default local database and persists in `backend/ticketing.db`.

## Run with PostgreSQL
From repository root run `docker compose up -d db`. In `backend/.env`, set `DATABASE_URL=postgresql+psycopg://encore:encore_local_password@localhost:5432/encore`, then start the API as above.

## Tests
Backend: `cd backend`, install requirements, then `pytest -v`.
Frontend: `cd frontend`, `npm install`, then `npm test`; production build: `npm run build`.

## Create an admin
For a fresh local database, register a normal user first. Promote that account using a one-time local database command (do not expose public admin registration):

```python
from app.database import SessionLocal
from app.models import User, Role
with SessionLocal() as db:
    user = db.query(User).filter_by(email="you@example.com").one()
    user.role = Role.ADMIN
    db.commit()
```
Run it from `backend` with `python -c "..."` or a Python shell. Then log out and back in so the UI/API uses the refreshed user role. After promoting the account, sign out and sign back in. The event page then displays the admin event creation form and Edit, Add Seats, and Delete controls.

## API overview
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/events`, `GET /api/events/search`
- Admin: `POST /api/events`, `PUT /api/events/{id}`, `DELETE /api/events/{id}`, `POST /api/events/{id}/add-seats`
- `POST /api/events/{id}/book`, `GET /api/bookings/me`, `POST /api/bookings/{id}/cancel`

All event and booking endpoints require `Authorization: Bearer <token>`.

## TDD and engineering notes
Tests are included for registration, authentication, admin authorization, duplicate event codes, booking totals, inventory restoration, over-capacity rejection, and repeat cancellation. The booking operation uses a conditional SQL `UPDATE` (`seats_available >= requested`) so concurrent requests cannot decrement inventory below zero. Run tests and add commits in a red → green → refactor sequence as you extend the suite. Do not claim a test passed unless you ran it in your environment.

## Screenshots

### Sign in & Registration
![Sign in screen](docs/screenshots/01-signin.png)
![Create account screen](docs/screenshots/02-register.png)

### Discover & Search Filters
![Discover events with search and filters](docs/screenshots/03-discover-filters.png)
![Discover empty calendar state](docs/screenshots/04-discover-empty.png)

### My Bookings
![My Bookings page](docs/screenshots/05-my-bookings.png)

## Test report
Full terminal test output is saved in [`test-report.txt`](test-report.txt):
- **Backend (`pytest -v`)**: 11 passed (`tests/test_auth_events.py`, `tests/test_booking.py`)
- **Frontend (`npm test`)**: 3 passed (`src/App.test.jsx`)

## My AI Usage
- **Tools used**: ChatGPT and Google Antigravity (Gemini).
- **How they were used**:
  - **ChatGPT**: Used to analyze the assessment requirements, propose the backend/frontend project structure and REST API endpoints, draft the initial FastAPI + SQLAlchemy implementation and test suite, and design the editorial React + Tailwind UI.
  - **Antigravity (Gemini)**: Used to run and verify the full-stack application end-to-end, diagnose and fix the SQLite naive-vs-aware datetime `TypeError` in `POST /api/events/{id}/book`, add whole-integer input validation and multi-field search/filter controls (`category`, `venue`, `date_from`, `date_to`, `min_price`, `max_price`), replace `window.prompt`/`confirm` admin actions with React modals, fix the Vitest configuration, and expand backend/frontend test coverage.
- **Reflection**: Using AI accelerated scaffolding, edge-case discovery, and test expansion, while running the real test suites and live servers caught subtle issues (such as SQLAlchemy's SQLite session synchronization on datetime comparisons, Vitest globals configuration, and strict `email-validator` domain validation) that required hands-on debugging and verification.
- **Prompt History**: Saved in [`prompts/`](prompts/).
