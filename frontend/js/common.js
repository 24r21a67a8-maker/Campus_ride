const logoutLink = document.getElementById("logout-link");
const loginLink = document.getElementById("nav-login");
if (localStorage.getItem("campusride_token")) {
  if (logoutLink) logoutLink.classList.remove("hidden");
  if (loginLink) loginLink.classList.add("hidden");
}
if (logoutLink) logoutLink.addEventListener("click", (e) => {
  e.preventDefault();
  localStorage.removeItem("campusride_token");
  localStorage.removeItem("campusride_user");
  location.href = "index.html";
});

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
