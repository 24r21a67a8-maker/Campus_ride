# CampusRide

CampusRide is a student ride-sharing app with a responsive HTML/CSS/JavaScript
frontend and a Python FastAPI backend. It supports account registration and
login, ride listings, and seat requests.

## Requirements
- Python 3.10+
- Node.js is not required.

## Run locally (Windows PowerShell)

```powershell
cd CampusRide\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```

The app is served at http://127.0.0.1:8000 and interactive API documentation
is at http://127.0.0.1:8000/docs. By default, SQLite is used and the database
is created automatically. Optional settings can be set in `backend/.env`;
`backend/.env.example` lists the available variables.

## First use
1. Open the frontend.
2. Register a student account.
3. Log in.
4. Open Offer Ride to publish a ride.
5. Open Find Ride to search and request a seat.

## Production notes
This is a learning/MVP project, not a production-ready transport service. Before
real-world deployment, add identity and vehicle verification, rate limiting,
moderation, HTTPS, secure token storage, audit logging, cancellation rules,
emergency workflows, and privacy controls for location sharing. Do not use real
student or payment data until security review and deployment hardening are complete.
