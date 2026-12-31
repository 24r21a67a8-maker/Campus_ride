const logoutLink = document.getElementById("logout-link");
const loginLink = document.getElementById("nav-login");
const profileMenu = document.querySelector(".profile-menu");
const profileButton = document.querySelector(".profile-button");
const profileName = document.getElementById("profile-name");
const profileEmail = document.getElementById("profile-email");
const profileAvatar = document.getElementById("profile-avatar");
const storedToken = localStorage.getItem("campusride_token");
let storedUser = null;
try {
  storedUser = JSON.parse(localStorage.getItem("campusride_user") || "null");
} catch (error) {
  console.error("Could not read the saved CampusRide profile.", error);
}

if (storedToken) {
  if (logoutLink) logoutLink.classList.remove("hidden");
  if (loginLink) loginLink.classList.add("hidden");
  if (profileMenu) profileMenu.classList.remove("hidden");
  const name = storedUser && typeof storedUser.name === "string" ? storedUser.name.trim() : "";
  const email = storedUser && typeof storedUser.email === "string" ? storedUser.email : "";
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase();
  if (profileButton) profileButton.setAttribute("aria-label", name ? `Open ${name}'s profile menu` : "Open profile menu");
  if (profileAvatar) profileAvatar.textContent = initials || "U";
  if (profileName) profileName.textContent = name || "CampusRide user";
  if (profileEmail) profileEmail.textContent = email;
}
if (logoutLink) logoutLink.addEventListener("click", (e) => {
  e.preventDefault();
  localStorage.removeItem("campusride_token");
  localStorage.removeItem("campusride_user");
  location.href = "index.html";
});

if (profileButton && profileMenu) {
  profileButton.addEventListener("click", () => {
    const isOpen = profileMenu.classList.toggle("open");
    profileButton.setAttribute("aria-expanded", String(isOpen));
  });
  document.addEventListener("click", (event) => {
    if (!profileMenu.contains(event.target)) {
      profileMenu.classList.remove("open");
      profileButton.setAttribute("aria-expanded", "false");
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      profileMenu.classList.remove("open");
      profileButton.setAttribute("aria-expanded", "false");
      profileButton.focus();
    }
  });
}

const profilePageName = document.getElementById("profile-page-name");
if (profilePageName && storedToken && storedUser) {
  const name = typeof storedUser.name === "string" ? storedUser.name : "CampusRide user";
  profilePageName.textContent = name;
  const nameField = document.getElementById("profile-detail-name");
  const emailField = document.getElementById("profile-detail-email");
  const collegeField = document.getElementById("profile-detail-college");
  const pageAvatar = document.getElementById("profile-page-avatar");
  if (nameField) nameField.textContent = name;
  if (emailField) emailField.textContent = typeof storedUser.email === "string" ? storedUser.email : "Not provided";
  if (collegeField) collegeField.textContent = typeof storedUser.college === "string" && storedUser.college ? storedUser.college : "Not provided";
  if (pageAvatar) pageAvatar.textContent = name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "U";
}

const menuButton = document.querySelector(".menu-button");
const nav = document.querySelector(".topbar nav");
if (menuButton && nav) {
  menuButton.addEventListener("click", () => {
    const isOpen = nav.classList.toggle("open");
    menuButton.setAttribute("aria-expanded", String(isOpen));
  });
  nav.querySelectorAll("a").forEach(link => link.addEventListener("click", () => {
    nav.classList.remove("open");
    menuButton.setAttribute("aria-expanded", "false");
  }));
}

document.querySelectorAll(".reveal").forEach((element, index) => {
  element.style.setProperty("--delay", `${Math.min(index * 70, 280)}ms`);
});

if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach(element => observer.observe(element));
} else {
  document.querySelectorAll(".reveal").forEach(element => element.classList.add("visible"));
}

const hero = document.querySelector(".hero");
if (hero && window.matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)").matches) {
  hero.addEventListener("pointermove", (event) => {
    const bounds = hero.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    hero.style.setProperty("--pointer-x", `${x * 10}px`);
    hero.style.setProperty("--pointer-y", `${y * 10}px`);
  });
  hero.addEventListener("pointerleave", () => {
    hero.style.setProperty("--pointer-x", "0px");
    hero.style.setProperty("--pointer-y", "0px");
  });
}
