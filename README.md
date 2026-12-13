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
After running the app, capture the sign-in screen, event listing/search, and My Bookings page. Add images under `docs/screenshots/` and embed them here before submission. This repository scaffold does not include fabricated screenshots.

## Test report
Generate the actual report with `cd backend && pytest -v` and `cd frontend && npm test`. Save terminal output as `test-report.txt`; do not report unexecuted tests as passing.

## My AI Usage
This assessment was developed with assistance from ChatGPT. AI was used to help interpret the assessment requirements, propose the project structure and API design, draft initial implementation and test cases, and review edge cases such as duplicate event codes, ticket inventory, booking ownership, cancellation and concurrency. The generated code must be reviewed, run, tested and understood by the candidate before submission. The candidate is responsible for all final design decisions, debugging, validation and explanations during the interview. AI improved development speed and helped create a systematic test checklist, but it does not replace understanding the code or verifying behavior.

## Git and AI co-authorship
Incubyte asks for a fresh repository and AI co-author trailers on commits where AI was used. Use the exact trailer format from the assessment, with the AI tool identity approved for your submission. Do not invent an email address; verify the co-author identity you intend to use.

## Submission checklist
- [ ] Fresh public GitHub repository; first commit created after receiving the assessment.
- [ ] Commit history shows incremental TDD work and AI co-author trailers where applicable.
- [ ] Actual backend/frontend test reports included.
- [ ] Screenshots captured from the running application.
- [ ] Complete, unedited AI conversation export(s) placed in `prompts/`.
- [ ] Candidate has reviewed and can explain the code, tests and trade-offs.
