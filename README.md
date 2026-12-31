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

## Google Maps location autocomplete
Pickup and destination suggestions and the map preview require a Google Maps
API key with Maps JavaScript API and Places API enabled (and billing configured
for the Google Cloud project). Copy `backend/.env.example` to `backend/.env`,
set `GOOGLE_MAPS_API_KEY`, then restart the backend. Restrict this browser key
to the app's HTTP referrers (for local development, `http://127.0.0.1:8000/*`
and `http://localhost:8000/*`) and to the required APIs. The key is necessarily
sent to the browser; do not use an unrestricted key. Without a configured key, the location inputs still accept text and the
browser's current-location button still works; Google Places suggestions and
interactive maps are unavailable.

The ride forms also include an offline dropdown of all 33 Telangana districts
and selected major towns. Exact addresses can be typed and selected from Google
Places when the API key is configured.

## Booking confirmation, pickup PIN, and live location
Passengers enter a pickup and drop location when requesting a seat. The driver
confirms the request, then the passenger's booking displays a six-digit pickup
PIN. The passenger's browser starts live location sharing after confirmation
and asks for location permission. Only the assigned driver can view the fresh
location. The driver enters the passenger's PIN on arrival; a correct PIN marks
the trip started, removes the stored live position, and reveals the passenger's
drop location to that driver. The passenger can stop sharing at any time, and
sharing also stops when leaving the bookings page or when the PIN is verified.

Only the latest position is retained. Locations older than 45 seconds are no
longer returned and are deleted the next time the driver checks the booking.
When Google Maps is enabled, its map service processes the coordinates to
display the driver's live map. Without a Maps key, the driver can still open
the passenger's current coordinates in Google Maps using the location link.
Browser location access requires a secure origin (localhost during development
or HTTPS in deployment).

Pickup PINs are encrypted using a key derived from `SECRET_KEY`. Configure a
strong `SECRET_KEY` and keep it stable across restarts so existing PINs remain
readable. Existing bookings receive generated pickup/drop details during app
startup; their pickup/drop default to the ride's route.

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
