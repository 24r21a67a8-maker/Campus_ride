const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");
const message = document.getElementById("form-message");
function showMessage(text, success=false) {
  if (!message) return;
  message.textContent = text;
  message.className = success ? "message success" : "message";
}
if (registerForm) registerForm.addEventListener("submit", async (e) => {
  e.preventDefault(); showMessage("Creating account...");
  const data = Object.fromEntries(new FormData(registerForm));
  try {
    const res = await fetch(`${API_BASE}/api/auth/register`, {
      method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(data)
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.detail || "Registration failed");
    showMessage("Account created. You can now log in.", true);
    registerForm.reset();
  } catch(err) { showMessage(err.message); }
});
if (loginForm) loginForm.addEventListener("submit", async (e) => {
  e.preventDefault(); showMessage("Logging in...");
  const data = Object.fromEntries(new FormData(loginForm));
  try {
    const res = await fetch(`${API_BASE}/api/auth/login`, {
      method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(data)
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.detail || "Login failed");
    localStorage.setItem("campusride_token", result.access_token);
    localStorage.setItem("campusride_user", JSON.stringify(result.user));
    location.href = "find-ride.html";
  } catch(err) { showMessage(err.message); }
});
