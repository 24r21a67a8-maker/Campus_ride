const placeInputs = Array.from(document.querySelectorAll("[data-place-autocomplete]"));
const liveMapContainers = Array.from(document.querySelectorAll("[data-live-location-map]"));
const hasLiveLocationPage = document.body.dataset.liveLocationPage === "true";

if (placeInputs.length || liveMapContainers.length || hasLiveLocationPage) {
  const mapElement = document.getElementById("route-map");
  const mapMessage = document.getElementById("map-message");
  const selectedPlaces = new Map();
  const markers = new Map();
  const liveMaps = new Map();
  const pendingLiveLocations = new Map();
  let routeMap = null;
  let mapsReady = false;

  function setMapMessage(message, isError = false) {
    if (!mapMessage) return;
    mapMessage.textContent = message;
    mapMessage.classList.toggle("message-error", isError);
  }

  function setLiveMapMessages(message) {
    document.querySelectorAll("[data-live-map-status]").forEach(element => {
      element.textContent = message;
    });
  }

  function showSelectedPlaces() {
    if (!routeMap || !selectedPlaces.size) return;
    const bounds = new google.maps.LatLngBounds();
    selectedPlaces.forEach((place, key) => {
      bounds.extend(place.location);
      let marker = markers.get(key);
      if (!marker) {
        marker = new google.maps.Marker({ map: routeMap, title: place.label });
        markers.set(key, marker);
      }
      marker.setPosition(place.location);
      marker.setTitle(place.label);
      marker.setMap(routeMap);
    });

    if (selectedPlaces.size === 1) {
      routeMap.setCenter(selectedPlaces.values().next().value.location);
      routeMap.setZoom(15);
    } else {
      routeMap.fitBounds(bounds, 48);
    }

    const labels = Array.from(selectedPlaces.values()).map(place => place.label);
    setMapMessage(`Showing ${labels.join(" and ")} on the map.`);
  }

  function selectPlace(key, input, place) {
    if (!place.geometry || !place.geometry.location) {
      selectedPlaces.delete(key);
      const marker = markers.get(key);
      if (marker) marker.setMap(null);
      setMapMessage("Choose a suggested result that includes a map location.", true);
      return;
    }

    const label = place.formatted_address || place.name || input.value;
    input.value = label;
    selectedPlaces.set(key, { location: place.geometry.location, label });
    showSelectedPlaces();
  }

  function initializeCampusRideMaps() {
    if (!window.google || !google.maps || (placeInputs.length && !google.maps.places)) {
      setMapMessage("Google Maps could not be initialized. Check that Maps JavaScript API and Places API are enabled.", true);
      setLiveMapMessages("Google Maps could not be initialized. Check API settings.");
      return;
    }

    if (mapElement) {
      routeMap = new google.maps.Map(mapElement, {
        center: { lat: 17.8, lng: 79.0 },
        zoom: 7,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        gestureHandling: "cooperative"
      });
    }
    mapsReady = true;
    window.campusRidePlacesReady = true;

    placeInputs.forEach(input => {
      const key = input.dataset.placeAutocomplete;
      const autocomplete = new google.maps.places.Autocomplete(input, {
        fields: ["formatted_address", "geometry", "name"],
        componentRestrictions: { country: "in" },
        bounds: new google.maps.LatLngBounds(
          { lat: 15.8, lng: 77.0 },
          { lat: 19.9, lng: 81.5 }
        ),
        strictBounds: true
      });
      autocomplete.addListener("place_changed", () => selectPlace(key, input, autocomplete.getPlace()));

      input.addEventListener("input", () => {
        if (!selectedPlaces.has(key)) return;
        selectedPlaces.delete(key);
        const marker = markers.get(key);
        if (marker) marker.setMap(null);
        if (selectedPlaces.size) showSelectedPlaces();
        else setMapMessage("Choose a suggested place to show it on the map.");
      });
      input.addEventListener("locationselected", () => showAddressOnMap(input));
      if (input.dataset.locationSelected === "true") showAddressOnMap(input);
    });

    document.querySelectorAll("[data-location-select]").forEach(select => {
      const geocodeSelection = () => {
        const input = document.getElementById(select.dataset.locationSelect);
        if (!input || !select.value || !routeMap) return;
        new google.maps.Geocoder().geocode({ address: `${select.value}, Telangana, India` }, (results, status) => {
          if (status === "OK" && results && results.length) {
            selectPlace(input.dataset.placeAutocomplete, input, results[0]);
          } else {
            setMapMessage("The selected town could not be located on the map.", true);
          }
        });
      };
      select.addEventListener("change", geocodeSelection);
      if (select.value) geocodeSelection();
    });

    setLiveMapMessages("Waiting for the passenger to share their location.");
    if (placeInputs.length) setMapMessage("Type a location or choose a Telangana place to show it on the map.");
    document.querySelectorAll(".location-suggestions").forEach(suggestions => suggestions.classList.remove("open"));
    document.querySelectorAll("[data-location-search]").forEach(input => input.setAttribute("aria-expanded", "false"));
    pendingLiveLocations.forEach((location, elementId) => {
      window.updateCampusRideLiveMap(elementId, location.latitude, location.longitude, location.label);
    });
  }

  function showAddressOnMap(input) {
    if (!routeMap || !input.value) return;
    new google.maps.Geocoder().geocode({ address: `${input.value}, Telangana, India` }, (results, status) => {
      if (status === "OK" && results && results.length) {
        selectPlace(input.dataset.placeAutocomplete, input, results[0]);
      } else {
        setMapMessage("The selected place could not be located on the map.", true);
      }
    });
  }

  window.updateCampusRideLiveMap = (elementId, latitude, longitude, label) => {
    pendingLiveLocations.set(elementId, { latitude, longitude, label });
    if (!mapsReady) return true;
    const element = document.getElementById(elementId);
    if (!element) return false;

    let liveMap = liveMaps.get(elementId);
    const position = { lat: latitude, lng: longitude };
    if (!liveMap) {
      const map = new google.maps.Map(element, {
        center: position,
        zoom: 15,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        gestureHandling: "cooperative"
      });
      const marker = new google.maps.Marker({ map, position, title: label });
      liveMap = { map, marker };
      liveMaps.set(elementId, liveMap);
    } else {
      liveMap.marker.setPosition(position);
      liveMap.marker.setTitle(label);
      liveMap.map.panTo(position);
    }
    pendingLiveLocations.delete(elementId);
    return true;
  };
  window.clearCampusRideLiveMap = elementId => {
    pendingLiveLocations.delete(elementId);
    const liveMap = liveMaps.get(elementId);
    if (liveMap) liveMap.marker.setMap(null);
  };

  document.querySelectorAll("[data-use-current-location]").forEach(button => {
    button.addEventListener("click", () => useCurrentLocation(button));
  });
  placeInputs.forEach(input => {
    input.addEventListener("input", event => {
      if (event.isTrusted && input.id === "search-source") {
        delete window.campusRidePickupCoordinates;
      }
    });
  });

  function useCurrentLocation(button) {
    if (!navigator.geolocation) {
      setMapMessage("This browser does not support current location.", true);
      return;
    }

    const input = document.getElementById(button.dataset.useCurrentLocation);
    if (!input) return;
    button.disabled = true;
    button.textContent = "Locating...";
    setMapMessage("Finding your current location...");

    navigator.geolocation.getCurrentPosition(position => {
      const { latitude, longitude } = position.coords;
      if (input.hasAttribute("data-location-search")) {
        window.campusRidePickupCoordinates = { latitude, longitude };
      }

      const location = mapsReady ? new google.maps.LatLng(latitude, longitude) : null;
      if (location && routeMap) {
        selectPlace(input.dataset.placeAutocomplete, input, {
          name: "My current location",
          geometry: { location }
        });
      } else {
        input.value = "My current location";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        setMapMessage("Current location selected. Live sharing starts after the driver confirms your booking.");
      }

      button.disabled = false;
      button.textContent = "Use my location";
    }, error => {
      button.disabled = false;
      button.textContent = "Use my location";
      const messages = {
        1: "Location permission was denied. Allow location access in your browser and try again.",
        2: "Your current location is unavailable right now.",
        3: "Finding your location timed out. Please try again."
      };
      setMapMessage(messages[error.code] || "Could not access your current location.", true);
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
  }

  async function loadGoogleMaps() {
    try {
      const response = await fetch(`${API_BASE}/api/public-config`);
      if (!response.ok) throw new Error(`Configuration request failed (${response.status})`);
      const config = await response.json();
      if (!config.google_maps_api_key) {
        setMapMessage("Google Maps needs a restricted API key. Set GOOGLE_MAPS_API_KEY in backend/.env and restart the app.");
        setLiveMapMessages("Google Map preview needs GOOGLE_MAPS_API_KEY in backend/.env.");
        return;
      }

      window.initCampusRideMaps = initializeCampusRideMaps;
      const parameters = new URLSearchParams({
        key: config.google_maps_api_key,
        libraries: "places",
        callback: "initCampusRideMaps",
        loading: "async",
        v: "weekly"
      });
      const script = document.createElement("script");
      script.src = `https://maps.googleapis.com/maps/api/js?${parameters.toString()}`;
      script.async = true;
      script.onerror = () => {
        setMapMessage("Google Maps failed to load. Check the API key and network connection.", true);
        setLiveMapMessages("Google Maps failed to load. Check the API key.");
      };
      document.head.appendChild(script);
    } catch (error) {
      setMapMessage(`Could not load map configuration: ${error.message}`, true);
      setLiveMapMessages(`Could not load map configuration: ${error.message}`);
    }
  }

  loadGoogleMaps();
}
