const token = () => localStorage.getItem("campusride_token");
const formMessage = document.getElementById("form-message");

function setMessage(text, success = false) {
  if (!formMessage) return;
  formMessage.textContent = text;
  formMessage.className = success ? "message success" : "message";
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[character]));
}

async function responseJson(response) {
  const result = await response.json();
  if (!response.ok) throw new Error(result.detail || "The request could not be completed.");
  return result;
}

async function loadRides(source = "", destination = "") {
  const list = document.getElementById("rides-list");
  if (!list) return;
  list.innerHTML = "<p class='muted'>Loading rides...</p>";
  const params = new URLSearchParams({ source, destination });

  try {
    const rides = await responseJson(await fetch(`${API_BASE}/api/rides?${params}`));
    if (!rides.length) {
      list.innerHTML = "<p class='muted'>No rides found. Try another route or check back later.</p>";
      return;
    }

    list.innerHTML = rides.map(ride => `<article class="ride-card">
      <span class="eyebrow">${escapeHtml(ride.vehicle)}</span>
      <h3>${escapeHtml(ride.source)} → ${escapeHtml(ride.destination)}</h3>
      <p>Driver: ${escapeHtml(ride.driver_name)}</p>
      <p>${escapeHtml(ride.ride_date)} at ${escapeHtml(ride.ride_time)}</p>
      <div class="ride-meta"><span class="pill">${ride.seats_available} seat(s) available</span><span class="pill">${escapeHtml(ride.vehicle)}</span></div>
      <p>${escapeHtml(ride.notes || "No additional notes")}</p>
      <button class="btn primary" type="button" data-book-ride="${ride.id}">Request a seat</button>
    </article>`).join("");
    list.querySelectorAll("[data-book-ride]").forEach(button => {
      button.addEventListener("click", () => bookRide(button.dataset.bookRide, button));
    });
  } catch (error) {
    list.innerHTML = `<p class="message">${escapeHtml(error.message)} Is the backend running?</p>`;
  }
}

async function bookRide(rideId, button) {
  if (!token()) {
    location.href = "login.html";
    return;
  }

  const pickup = document.getElementById("search-source").value.trim();
  const drop = document.getElementById("search-destination").value.trim();
  if (!pickup || !drop) {
    setMessage("Enter both pickup and drop locations before requesting a seat.");
    return;
  }

  button.disabled = true;
  button.classList.add("is-loading");
  button.textContent = "Sending request...";
  try {
    const response = await fetch(`${API_BASE}/api/rides/${encodeURIComponent(rideId)}/book`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token()}`
      },
      body: JSON.stringify({ pickup_location: pickup, drop_location: drop })
    });
    await responseJson(response);
    location.href = "booking.html?requested=1";
  } catch (error) {
    button.disabled = false;
    button.classList.remove("is-loading");
    button.textContent = "Request a seat";
    window.alert(error.message);
  }
}

const searchForm = document.getElementById("search-form");
if (searchForm) {
  loadRides();
  searchForm.addEventListener("submit", event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(searchForm));
    loadRides(window.campusRidePickupCoordinates ? "" : data.source, data.destination);
  });
}

const offerForm = document.getElementById("offer-form");
if (offerForm) {
  offerForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!token()) {
      setMessage("Please log in before publishing a ride.");
      return;
    }

    setMessage("Publishing ride...");
    const data = Object.fromEntries(new FormData(offerForm));
    data.seats_total = Number(data.seats_total);
    try {
      const response = await fetch(`${API_BASE}/api/rides`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`
        },
        body: JSON.stringify(data)
      });
      await responseJson(response);
      setMessage("Ride published successfully!", true);
      offerForm.reset();
    } catch (error) {
      setMessage(error.message);
    }
  });
}

const bookingsList = document.getElementById("bookings-list");
const receivedBookingsList = document.getElementById("received-bookings-list");
const bookingStatusMessage = document.getElementById("booking-status-message");
const activeLocationShares = new Map();
const attemptedLocationShares = new Set();
const stoppedLocationShares = new Set();
const failedLocationShares = new Set();

function bookingCard(booking, received = false) {
  const route = `${escapeHtml(booking.source)} → ${escapeHtml(booking.destination)}`;
  const passengerRoute = `${escapeHtml(booking.pickup_location || booking.source)} → ${escapeHtml(booking.drop_location || "Drop shown after pickup PIN")}`;
  const person = received
    ? `Request from ${escapeHtml(booking.passenger_name)}`
    : `Driver: ${escapeHtml(booking.driver_name)}`;
  const status = escapeHtml(booking.status);
  const actions = received && booking.status === "requested"
    ? `<div class="booking-actions">
        <button class="btn primary" type="button" data-booking-decision="confirmed" data-booking-id="${booking.id}">Confirm request</button>
        <button class="btn secondary" type="button" data-booking-decision="declined" data-booking-id="${booking.id}">Decline</button>
      </div>`
    : "";
  const bookingId = String(booking.id);
  const sharing = activeLocationShares.has(bookingId);
  const pickupComplete = Boolean(booking.pickup_verified);
  const passengerSharingStatus = sharing
    ? "Sharing live location with the driver."
    : failedLocationShares.has(bookingId)
      ? "Location sharing did not start. Check browser permission and retry."
      : stoppedLocationShares.has(bookingId)
        ? "Location sharing is stopped."
        : "Location sharing starts automatically after confirmation. Browser permission is required.";
  const liveLocationView = received && booking.status === "confirmed" && !pickupComplete
    ? `<div class="live-location-viewer">
        <strong>Passenger live location</strong>
        <p id="live-location-status-${booking.id}" class="small muted">Waiting for the passenger's current location. It will appear after browser permission is granted.</p>
        <div id="live-location-map-${booking.id}" class="live-location-map" data-live-location-map></div>
        <a id="live-location-link-${booking.id}" class="hidden" target="_blank" rel="noopener noreferrer">Open latest location in Google Maps</a>
        <span class="live-map-help" data-live-map-status>Live map requires Google Maps configuration; the location link remains available.</span>
      </div>`
    : "";
  const passengerSharing = !received && booking.status === "confirmed" && !pickupComplete
    ? `<div class="passenger-location-sharing">
        <p class="small muted">Your current location is shared only with this ride's driver after confirmation. Sharing stops when you stop it, leave this page, or the pickup PIN is verified.</p>
        <button class="btn ${sharing ? "secondary" : "primary"}" type="button" data-location-action="${sharing ? "stop" : "start"}" data-booking-id="${booking.id}">${sharing ? "Stop sharing" : failedLocationShares.has(bookingId) || stoppedLocationShares.has(bookingId) ? "Start live location" : "Location sharing starts automatically"}</button>
        <p id="passenger-location-status-${booking.id}" class="small location-share-status" role="status">${escapeHtml(passengerSharingStatus)}</p>
      </div>`
    : "";
  const verificationForm = received && booking.status === "confirmed" && !pickupComplete
    ? `<form class="pickup-verification" data-verify-booking="${booking.id}">
        <label>Passenger pickup PIN<input name="pin" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required aria-label="Six-digit passenger pickup PIN"></label>
        <button class="btn primary" type="submit">Verify PIN &amp; start trip</button>
        <p class="small location-share-status" data-pin-status role="status"></p>
      </form>`
    : "";
  const tripStatus = pickupComplete
    ? `<p class="trip-started">${received ? `Pickup verified. Drop location: ${escapeHtml(booking.drop_location || "")}` : "Pickup verified. Your trip has started and the driver can now see your drop location."}</p>`
    : "";
  return `<article class="ride-card booking-card status-${status}">
    <div class="booking-card-top"><span class="eyebrow">${received ? "RIDE REQUEST" : "BOOKING"} #${booking.id}</span><span class="pill status-pill status-${status}">${status}</span></div>
    <h3>${received ? route : passengerRoute}</h3>
    ${received ? `<p class="small muted">Passenger pickup: ${escapeHtml(booking.pickup_location || booking.source)}</p>` : ""}
    <p>${person}</p>
    <p>${escapeHtml(booking.ride_date)} at ${escapeHtml(booking.ride_time)} · ${escapeHtml(booking.vehicle)}</p>
    ${!received && booking.status === "confirmed" && !pickupComplete && booking.pickup_pin ? `<p class="pickup-pin">Pickup PIN: <strong>${escapeHtml(booking.pickup_pin)}</strong></p>` : ""}
    ${actions}
    ${verificationForm}
    ${tripStatus}
    ${liveLocationView}
    ${passengerSharing}
  </article>`;
}

function renderBookingList(list, bookings, received = false) {
  if (!list) return;
  if (!bookings.length) {
    list.innerHTML = received
      ? "<p class='muted'>No one has requested a seat on your rides yet.</p>"
      : "<p class='muted'>You have no booking requests yet.</p>";
    return;
  }
  list.innerHTML = bookings.map(booking => bookingCard(booking, received)).join("");
}

async function loadBookingLists() {
  if (!bookingsList && !receivedBookingsList) return;
  if (!token()) {
    if (bookingsList) bookingsList.innerHTML = '<p>Please <a href="login.html">log in</a> to see your bookings.</p>';
    if (receivedBookingsList) receivedBookingsList.innerHTML = '<p>Please <a href="login.html">log in</a> to manage ride requests.</p>';
    return;
  }

  if (bookingsList) {
    try {
      const bookings = await responseJson(await fetch(`${API_BASE}/api/bookings/mine`, {
        headers: { Authorization: `Bearer ${token()}` }
      }));
      renderBookingList(bookingsList, bookings);
      const currentBookings = new Map(bookings.map(booking => [String(booking.id), booking]));
      for (const [bookingId] of activeLocationShares) {
        const booking = currentBookings.get(bookingId);
        if (!booking || booking.status !== "confirmed" || booking.pickup_verified) {
          await stopPassengerLocationShare(
            bookingId,
            bookingsList.querySelector(`[data-booking-id="${bookingId}"][data-location-action]`),
            booking && booking.pickup_verified ? "Pickup verified. Live location sharing has ended." : "Live location sharing stopped."
          );
        }
      }
      bookings.filter(booking =>
        booking.status === "confirmed" &&
        !booking.pickup_verified &&
        !activeLocationShares.has(String(booking.id)) &&
        !attemptedLocationShares.has(String(booking.id)) &&
        !stoppedLocationShares.has(String(booking.id))
      ).forEach(booking => {
        const bookingId = String(booking.id);
        const button = bookingsList.querySelector(`[data-booking-id="${bookingId}"][data-location-action]`);
        if (!button) return;
        attemptedLocationShares.add(bookingId);
        startPassengerLocationShare(bookingId, button);
      });
    } catch (error) {
      bookingsList.innerHTML = `<p class="message">${escapeHtml(error.message)}</p>`;
    }
  }

  if (receivedBookingsList) {
    try {
      const bookings = await responseJson(await fetch(`${API_BASE}/api/bookings/received`, {
        headers: { Authorization: `Bearer ${token()}` }
      }));
      renderBookingList(receivedBookingsList, bookings, true);
      bookings.filter(booking => booking.status === "confirmed").forEach(refreshLiveLocation);
    } catch (error) {
      receivedBookingsList.innerHTML = `<p class="message">${escapeHtml(error.message)}</p>`;
    }
  }
}

async function refreshLiveLocation(booking) {
  const status = document.getElementById(`live-location-status-${booking.id}`);
  const link = document.getElementById(`live-location-link-${booking.id}`);
  if (!status || !link) return;

  try {
    const result = await responseJson(await fetch(`${API_BASE}/api/bookings/${encodeURIComponent(booking.id)}/live-location`, {
      headers: { Authorization: `Bearer ${token()}` }
    }));
    if (!result.location) {
      status.textContent = "Waiting for the passenger to start sharing. Only a fresh, opted-in location is shown.";
      link.classList.add("hidden");
      if (window.clearCampusRideLiveMap) window.clearCampusRideLiveMap(`live-location-map-${booking.id}`);
      return;
    }

    const location = result.location;
    const updatedAt = new Date(`${location.updated_at}Z`).toLocaleTimeString();
    status.textContent = `${location.passenger_name} is sharing · updated ${updatedAt}`;
    link.href = `https://www.google.com/maps?q=${encodeURIComponent(`${location.latitude},${location.longitude}`)}`;
    link.classList.remove("hidden");
    if (window.updateCampusRideLiveMap) {
      window.updateCampusRideLiveMap(
        `live-location-map-${booking.id}`,
        location.latitude,
        location.longitude,
        `${location.passenger_name}'s live location`
      );
    }
  } catch (error) {
    status.textContent = error.message;
  }
}

async function sendPassengerLocation(bookingId, position, share) {
  const response = await fetch(`${API_BASE}/api/bookings/${encodeURIComponent(bookingId)}/live-location`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token()}`
    },
    body: JSON.stringify({
      latitude: position.coords.latitude,
      longitude: position.coords.longitude
    })
  });
  await responseJson(response);
  if (activeLocationShares.get(bookingId) !== share) return;
  const status = document.getElementById(`passenger-location-status-${bookingId}`);
  if (status) status.textContent = "Your live location is shared only with this ride's driver.";
}

async function startPassengerLocationShare(bookingId, button) {
  const status = document.getElementById(`passenger-location-status-${bookingId}`);
  if (!navigator.geolocation) {
    failedLocationShares.add(bookingId);
    if (status) status.textContent = "This browser does not support live location sharing.";
    return;
  }

  attemptedLocationShares.add(bookingId);
  stoppedLocationShares.delete(bookingId);
  failedLocationShares.delete(bookingId);
  if (status) status.textContent = "Waiting for location permission...";
  if (button) {
    button.dataset.locationAction = "stop";
    button.textContent = "Stop sharing";
    button.classList.remove("primary");
    button.classList.add("secondary");
  }

  const share = { watchId: null, lastSentAt: 0, sending: false };
  activeLocationShares.set(bookingId, share);
  share.watchId = navigator.geolocation.watchPosition(position => {
    const now = Date.now();
    if (share.sending || now - share.lastSentAt < 8000) return;
    share.lastSentAt = now;
    share.sending = true;
    share.inFlight = sendPassengerLocation(bookingId, position, share);
    share.inFlight.catch(error => {
      if (status) status.textContent = `Location update failed: ${error.message}`;
    }).finally(() => {
      share.sending = false;
      share.inFlight = null;
    });
  }, error => {
    const messages = {
      1: "Location permission was denied. Sharing has stopped.",
      2: "Your location is unavailable. Sharing has stopped.",
      3: "Getting your location timed out. Sharing has stopped."
    };
    const message = messages[error.code] || "Could not read your location.";
    failedLocationShares.add(bookingId);
    stopPassengerLocationShare(bookingId, button, message);
  }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 });
  if (status) status.textContent = "Waiting for your current location...";
}

async function stopPassengerLocationShare(bookingId, button, finalMessage = "Live location sharing stopped.") {
  const share = activeLocationShares.get(bookingId);
  if (share && share.watchId !== null) navigator.geolocation.clearWatch(share.watchId);
  activeLocationShares.delete(bookingId);
  if (share && share.inFlight) await share.inFlight.catch(() => {});
  if (finalMessage === "Live location sharing stopped.") stoppedLocationShares.add(bookingId);
  if (button) {
    button.disabled = true;
    button.dataset.locationAction = "start";
    button.textContent = failedLocationShares.has(bookingId) || stoppedLocationShares.has(bookingId)
      ? "Start live location"
      : "Location sharing starts automatically";
    button.classList.remove("secondary");
    button.classList.add("primary");
  }

  const status = document.getElementById(`passenger-location-status-${bookingId}`);
  try {
    const response = await fetch(`${API_BASE}/api/bookings/${encodeURIComponent(bookingId)}/live-location`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token()}` }
    });
    await responseJson(response);
    if (status) status.textContent = finalMessage;
  } catch (error) {
    if (status) status.textContent = `Sharing stopped on this device. Server location will expire shortly: ${error.message}`;
  } finally {
    if (button) button.disabled = false;
  }
}

if (bookingsList) {
  bookingsList.addEventListener("click", event => {
    const button = event.target.closest("[data-location-action]");
    if (!button) return;
    const bookingId = String(button.dataset.bookingId);
    if (button.dataset.locationAction === "start") startPassengerLocationShare(bookingId, button);
    else stopPassengerLocationShare(bookingId, button);
  });
}

if (receivedBookingsList) {
  receivedBookingsList.addEventListener("submit", async event => {
    const form = event.target.closest("[data-verify-booking]");
    if (!form) return;
    event.preventDefault();
    const bookingId = String(form.dataset.verifyBooking);
    const status = form.querySelector("[data-pin-status]");
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    if (status) status.textContent = "Verifying pickup PIN...";

    try {
      const response = await fetch(`${API_BASE}/api/bookings/${encodeURIComponent(bookingId)}/verify-pickup`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`
        },
        body: JSON.stringify({ pin: new FormData(form).get("pin") })
      });
      await responseJson(response);
      if (status) status.textContent = "PIN verified. The passenger's drop location is now visible.";
      await loadBookingLists();
    } catch (error) {
      if (status) status.textContent = error.message;
      button.disabled = false;
    }
  });

  receivedBookingsList.addEventListener("click", async event => {
    const button = event.target.closest("[data-booking-decision]");
    if (!button) return;
    const bookingId = button.dataset.bookingId;
    const decision = button.dataset.bookingDecision;
    const actionButtons = receivedBookingsList.querySelectorAll(`[data-booking-id="${bookingId}"]`);
    actionButtons.forEach(actionButton => {
      actionButton.disabled = true;
      actionButton.classList.add("is-loading");
    });
    if (bookingStatusMessage) {
      bookingStatusMessage.textContent = decision === "confirmed" ? "Confirming request..." : "Declining request...";
      bookingStatusMessage.className = "message";
    }

    try {
      const response = await fetch(`${API_BASE}/api/bookings/${encodeURIComponent(bookingId)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`
        },
        body: JSON.stringify({ status: decision })
      });
      await responseJson(response);
      if (bookingStatusMessage) {
        bookingStatusMessage.textContent = decision === "confirmed" ? "Booking confirmed." : "Request declined and the seat is available again.";
        bookingStatusMessage.className = "message success";
      }
      await loadBookingLists();
    } catch (error) {
      if (bookingStatusMessage) {
        bookingStatusMessage.textContent = error.message;
        bookingStatusMessage.className = "message";
      }
      actionButtons.forEach(actionButton => {
        actionButton.disabled = false;
        actionButton.classList.remove("is-loading");
      });
    }
  });
}

if (bookingsList || receivedBookingsList) {
  const notice = document.getElementById("booking-notice");
  if (notice && new URLSearchParams(location.search).get("requested") === "1") {
    notice.classList.remove("hidden");
  }
  loadBookingLists();
  window.setInterval(() => {
    if (!document.hidden) loadBookingLists();
  }, 12000);
}

window.addEventListener("pagehide", () => {
  activeLocationShares.forEach((share, bookingId) => {
    if (share.watchId !== null) navigator.geolocation.clearWatch(share.watchId);
    fetch(`${API_BASE}/api/bookings/${encodeURIComponent(bookingId)}/live-location`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token()}` },
      keepalive: true
    }).catch(error => console.error("Could not stop live location sharing during page exit.", error));
  });
  activeLocationShares.clear();
});
