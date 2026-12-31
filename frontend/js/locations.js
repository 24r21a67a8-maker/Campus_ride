const telanganaDistricts = [
  "Adilabad",
  "Bhadradri Kothagudem",
  "Hanamkonda",
  "Hyderabad",
  "Jagtial",
  "Jangaon",
  "Jayashankar Bhupalpally",
  "Jogulamba Gadwal",
  "Kamareddy",
  "Karimnagar",
  "Khammam",
  "Komaram Bheem Asifabad",
  "Mahabubabad",
  "Mahabubnagar",
  "Mancherial",
  "Medak",
  "Medchal-Malkajgiri",
  "Mulugu",
  "Nagarkurnool",
  "Nalgonda",
  "Narayanpet",
  "Nirmal",
  "Nizamabad",
  "Peddapalli",
  "Rajanna Sircilla",
  "Rangareddy",
  "Sangareddy",
  "Siddipet",
  "Suryapet",
  "Vikarabad",
  "Wanaparthy",
  "Warangal",
  "Yadadri Bhuvanagiri"
];

const telanganaTowns = [
  "Hyderabad - Ameerpet",
  "Hyderabad - Banjara Hills",
  "Hyderabad - Gachibowli",
  "Hyderabad - Hitech City",
  "Hyderabad - Kukatpally",
  "Hyderabad - LB Nagar",
  "Hyderabad - Madhapur",
  "Hyderabad - Mehdipatnam",
  "Hyderabad - Secunderabad",
  "Hyderabad - Uppal",
  "Adilabad",
  "Armoor",
  "Asifabad",
  "Bhadrachalam",
  "Bhongir",
  "Bodhan",
  "Gadwal",
  "Huzurabad",
  "Ibrahimpatnam",
  "Jagtial",
  "Jangaon",
  "Kamareddy",
  "Karimnagar",
  "Khammam",
  "Kothagudem",
  "Mahabubabad",
  "Mahabubnagar",
  "Mancherial",
  "Manuguru",
  "Medak",
  "Miryalaguda",
  "Mulugu",
  "Nagarkurnool",
  "Nalgonda",
  "Nirmal",
  "Nizamabad",
  "Palvancha",
  "Patancheru",
  "Peddapalli",
  "Ramagundam",
  "Sangareddy",
  "Shadnagar",
  "Siddipet",
  "Sircilla",
  "Suryapet",
  "Tandur",
  "Vikarabad",
  "Wanaparthy",
  "Warangal - Hanamkonda",
  "Warangal - Kazipet",
  "Yadagirigutta",
  "Zaheerabad"
];

document.querySelectorAll("[data-location-select]").forEach(select => {
  const districtGroup = document.createElement("optgroup");
  districtGroup.label = "Districts";
  telanganaDistricts.forEach(name => districtGroup.append(new Option(name, name)));

  const townGroup = document.createElement("optgroup");
  townGroup.label = "Cities and towns";
  const searchTownsOnly = select.dataset.locationMode === "towns";
  const towns = searchTownsOnly
    ? telanganaTowns
    : telanganaTowns.filter(name => !telanganaDistricts.includes(name));
  towns.forEach(name => townGroup.append(new Option(name, name)));

  if (!searchTownsOnly) select.append(districtGroup);
  select.append(townGroup);
  select.addEventListener("change", () => {
    if (!select.value) return;
    const input = document.getElementById(select.dataset.locationSelect);
    if (!input) return;
    input.value = select.value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
});

document.querySelectorAll("[data-location-search]").forEach(input => {
  const suggestions = document.getElementById(input.getAttribute("aria-controls"));
  if (!suggestions) return;

  function closeSuggestions() {
    suggestions.classList.remove("open");
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }

  function chooseLocation(name) {
    input.value = name;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dataset.locationSelected = "true";
    closeSuggestions();
    input.dispatchEvent(new Event("locationselected"));
  }

  function showSuggestions() {
    if (window.campusRidePlacesReady) {
      closeSuggestions();
      return;
    }

    const query = input.value.trim().toLocaleLowerCase();
    const matches = telanganaTowns
      .filter(name => !query || name.toLocaleLowerCase().includes(query))
      .sort((left, right) => {
        if (!query) return 0;
        const leftStarts = left.toLocaleLowerCase().startsWith(query);
        const rightStarts = right.toLocaleLowerCase().startsWith(query);
        return Number(rightStarts) - Number(leftStarts) || left.localeCompare(right);
      })
      .slice(0, 8);

    suggestions.replaceChildren();
    matches.forEach((name, index) => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "location-suggestion";
      option.id = `${suggestions.id}-option-${index}`;
      option.setAttribute("role", "option");
      option.textContent = name;
      option.addEventListener("pointerdown", event => {
        event.preventDefault();
        chooseLocation(name);
      });
      suggestions.append(option);
    });

    suggestions.classList.toggle("open", matches.length > 0);
    input.setAttribute("aria-expanded", String(matches.length > 0));
    input.removeAttribute("aria-activedescendant");
  }

  input.addEventListener("focus", showSuggestions);
  input.addEventListener("input", () => {
    delete input.dataset.locationSelected;
    showSuggestions();
  });
  input.addEventListener("keydown", event => {
    const options = Array.from(suggestions.querySelectorAll("[role=option]"));
    if (event.key === "Escape") {
      closeSuggestions();
      return;
    }
    if (!options.length || (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "Enter")) return;

    const activeIndex = options.findIndex(option => option.id === input.getAttribute("aria-activedescendant"));
    if (event.key === "Enter") {
      if (activeIndex >= 0) {
        event.preventDefault();
        chooseLocation(options[activeIndex].textContent);
      }
      return;
    }

    event.preventDefault();
    const nextIndex = event.key === "ArrowDown"
      ? (activeIndex + 1) % options.length
      : (activeIndex <= 0 ? options.length - 1 : activeIndex - 1);
    input.setAttribute("aria-activedescendant", options[nextIndex].id);
    options.forEach((option, index) => option.classList.toggle("active", index === nextIndex));
  });
  input.addEventListener("blur", () => window.setTimeout(closeSuggestions, 120));
});
