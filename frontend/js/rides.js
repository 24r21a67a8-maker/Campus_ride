const token = () => localStorage.getItem("campusride_token");
const msg = document.getElementById("form-message");
function setMessage(text, ok=false) { if(msg){msg.textContent=text;msg.className=ok?"message success":"message";} }
async function loadRides(source="", destination="") {
  const list = document.getElementById("rides-list"); if (!list) return;
  list.innerHTML = "<p class='muted'>Loading rides...</p>";
  const params = new URLSearchParams({source,destination});
  try {
    const res = await fetch(`${API_BASE}/api/rides?${params}`);
    const rides = await res.json();
    if (!rides.length) { list.innerHTML = "<p class='muted'>No rides found. Try another route or check back later.</p>"; return; }
    list.innerHTML = rides.map(r => `<article class="ride-card">
      <span class="eyebrow">${escapeHtml(r.vehicle)}</span>
      <h3>${escapeHtml(r.source)} → ${escapeHtml(r.destination)}</h3>
      <p>Driver: ${escapeHtml(r.driver_name)}</p>
      <p>${escapeHtml(r.ride_date)} at ${escapeHtml(r.ride_time)}</p>
      <div class="ride-meta"><span class="pill">${r.seats_available} seat(s) available</span><span class="pill">${escapeHtml(r.vehicle)}</span></div>
      <p>${escapeHtml(r.notes || "No additional notes")}</p>
      <button class="btn primary" onclick="bookRide(${r.id})">Request a seat</button>
    </article>`).join("");
  } catch(e) { list.innerHTML = "<p class='message'>Could not load rides. Is the backend running?</p>"; }
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
async function bookRide(id) {
  if (!token()) { location.href = "login.html"; return; }
  try {
    const res = await fetch(`${API_BASE}/api/rides/${id}/book`, {
      method:"POST", headers:{Authorization:`Bearer ${token()}`}
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Booking request failed");
    alert("Seat request submitted!");
    loadRides();
  } catch(e) { alert(e.message); }
}
const searchForm = document.getElementById("search-form");
if (searchForm) { loadRides(); searchForm.addEventListener("submit", e => {
  e.preventDefault(); const d=Object.fromEntries(new FormData(searchForm)); loadRides(d.source,d.destination);
}); }
const offerForm = document.getElementById("offer-form");
if (offerForm) offerForm.addEventListener("submit", async e => {
  e.preventDefault();
  if (!token()) { setMessage("Please log in before publishing a ride."); return; }
  setMessage("Publishing ride...");
  const data=Object.fromEntries(new FormData(offerForm)); data.seats_total=Number(data.seats_total);
  try {
    const res=await fetch(`${API_BASE}/api/rides`, {method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token()}`},body:JSON.stringify(data)});
    const result=await res.json(); if(!res.ok) throw new Error(result.detail || "Could not publish ride");
    setMessage("Ride published successfully!",true); offerForm.reset();
  } catch(err) { setMessage(err.message); }
});
const bookingsList = document.getElementById("bookings-list");
if (bookingsList) (async () => {
  if (!token()) { bookingsList.innerHTML='<p>Please <a href="login.html">log in</a> to see your bookings.</p>'; return; }
  try {
    const res=await fetch(`${API_BASE}/api/bookings/mine`,{headers:{Authorization:`Bearer ${token()}`}});
    const data=await res.json(); if(!res.ok) throw new Error(data.detail || "Could not load bookings");
    bookingsList.innerHTML=data.length?data.map(b=>`<article class="ride-card"><h3>Booking #${b.id}</h3><p>Ride ID: ${b.ride_id}</p><span class="pill">${escapeHtml(b.status)}</span></article>`).join(""):"<p class='muted'>You have no booking requests yet.</p>";
  } catch(e) { bookingsList.textContent=e.message; }
})();
