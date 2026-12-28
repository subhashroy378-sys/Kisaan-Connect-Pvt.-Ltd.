import React, {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
} from "react";
import "./location.css";

const DeliveryLocation = createContext(null);
const clock = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
  hour12: true,
});
function Clock() {
  const [now, tick] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => tick(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <time dateTime={now.toISOString()}>{clock.format(now)} IST</time>;
}
export function LocationProvider({ children }) {
  const [place, setPlace] = useState(null);
  const [picker, open] = useState(null);
  function finish(next) {
    setPlace(next);
    picker.accept?.(next);
    open(null);
  }
  return (
    <DeliveryLocation.Provider value={{ place, open }}>
      {children}
      {picker && (
        <Picker initial={place} confirm={finish} close={() => open(null)} />
      )}
    </DeliveryLocation.Provider>
  );
}
export function LocationBar() {
  const { place, open } = useContext(DeliveryLocation);
  return (
    <div className="location-bar" id="locationBar">
      <span className="loc-text" title={place?.label}>
        📍 {place?.label || "Delivery location"}
      </span>
      <Clock />
      <button className="loc-detect" onClick={() => open({})}>
        {place ? "Change" : "Choose location"}
      </button>
    </div>
  );
}
export function MapLink({ pin }) {
  if (!pin) return null;
  return (
    <a
      className="pin-link"
      target="_blank"
      rel="noreferrer"
      href={
        "https://www.openstreetmap.org/?mlat=" +
        pin.lat +
        "&mlon=" +
        pin.lng +
        "#map=17/" +
        pin.lat +
        "/" +
        pin.lng
      }
    >
      View delivery pin ↗
    </a>
  );
}
export function CheckoutLocation({ address, fill }) {
  const { place, open } = useContext(DeliveryLocation);
  const [attached, attach] = useState(null);
  function accept(next) {
    attach(next?.pin || null);
    if (next?.area && !address.trim()) fill(next.area);
  }
  return (
    <div className="geo-checkout">
      <Clock />
      <strong>
        {attached
          ? "Pin attached to this order"
          : place?.label || "Delivery location (optional)"}
      </strong>
      {attached && (
        <>
          <MapLink pin={attached} />
          <input type="hidden" name="pinLat" value={attached.lat} />
          <input type="hidden" name="pinLng" value={attached.lng} />
          <button
            type="button"
            className="market-action"
            onClick={() => attach(null)}
          >
            Remove pin
          </button>
        </>
      )}
      {!attached && place && (
        <button
          type="button"
          className="filter-tab"
          onClick={() => accept(place)}
          disabled={!place.pin && !!address.trim()}
        >
          {place.pin ? "Attach selected pin" : "Use area in empty address"}
        </button>
      )}
      <button
        type="button"
        className="filter-tab"
        onClick={() => open({ accept })}
      >
        {attached ? "Change pin" : "Detect or choose location"}
      </button>
      <small>
        Include your house, street and PIN code below. A confirmed pin is shared
        with the store at checkout.
      </small>
    </div>
  );
}

let lastLookup = 0;
function Picker({ initial, confirm, close }) {
  const dialog = useRef(null),
    target = useRef(null),
    map = useRef(null),
    marker = useRef(null);
  const [pin, setPin] = useState(initial?.pin || null);
  const [area, setArea] = useState(initial?.area || "");
  const [live, track] = useState(false),
    [note, message] = useState(""),
    [mapError, warn] = useState(false);
  const [looking, lookup] = useState(false);
  const query = useRef(null);
  const [loaded, ready] = useState(false);
  function move(lat, lng) {
    query.current?.abort();
    setPin({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
    setArea("");
  }
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    let active = true;
    Promise.all([
      import("./leaflet/leaflet.js"),
      import("./leaflet/leaflet.css"),
    ])
      .then(([L]) => {
        if (!active) return;
        const m = L.map(target.current, { scrollWheelZoom: false }).setView(
          [22.6, 79],
          4,
        );
        map.current = m;
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
        })
          .on("tileerror", () => warn(true))
          .addTo(m);
        marker.current = L.circleMarker([0, 0], {
          radius: 9,
          color: "white",
          weight: 3,
          fillColor: "#c64816",
          fillOpacity: 1,
          interactive: false,
        });
        m.on("click", (e) => {
          const { lat, lng } = e.latlng.wrap();
          track(false);
          move(lat, lng);
          message("Pin selected on the map.");
        });
        ready(true);
      })
      .catch(() => warn(true));
    return () => {
      active = false;
      query.current?.abort();
      map.current?.remove();
      el.close();
      document.body.style.overflow = previous;
    };
  }, []);
  useEffect(() => {
    if (!loaded) return;
    if (!pin) {
      marker.current.remove();
      return;
    }
    const m = map.current;
    marker.current.setLatLng(pin).addTo(m);
    m.setView(pin, m.getZoom() < 10 ? 16 : m.getZoom(), { animate: false });
  }, [pin, loaded]);
  useEffect(() => {
    if (!live) return;
    if (!window.isSecureContext || !navigator.geolocation) {
      message(
        "Location needs HTTPS or localhost. Select a pin or type your area.",
      );
      track(false);
      return;
    }
    let active = true;
    message("Finding your position…");
    const id = navigator.geolocation.watchPosition(
      (p) => {
        if (!active) return;
        move(p.coords.latitude, p.coords.longitude);
        message(
          "Updated " +
            clock.format(new Date(p.timestamp)) +
            " IST · Accuracy about " +
            Math.ceil(p.coords.accuracy) +
            " m. Check the pin before confirming.",
        );
      },
      (e) => {
        if (!active) return;
        message(
          e.code === 1
            ? "Location blocked. Allow location in site permissions or choose manually."
            : "Could not get a position. Try again or choose manually.",
        );
        track(false);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
    return () => {
      active = false;
      navigator.geolocation.clearWatch(id);
    };
  }, [live]);

  async function findArea() {
    if (Date.now() - lastLookup < 1500)
      return message("Wait a moment before trying again.");
    lastLookup = Date.now();
    const controller = new AbortController();
    query.current = controller;
    lookup(true);
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const params = new URLSearchParams({
        format: "jsonv2",
        lat: pin.lat.toFixed(3),
        lon: pin.lng.toFixed(3),
        zoom: "14",
        "accept-language": "en",
      });
      const response = await fetch(
        "https://nominatim.openstreetmap.org/reverse?" + params,
        { signal: controller.signal },
      );
      if (!response.ok) throw Error();
      const { address: a } = await response.json();
      const text = [
        ...new Set(
          [
            a.suburb || a.neighbourhood,
            a.city || a.town || a.village || a.county,
            a.state,
            a.postcode,
          ].filter(Boolean),
        ),
      ].join(", ");
      if (!text) throw Error();
      if (!controller.signal.aborted) {
        setArea(text.slice(0, 150));
        message("Check the suggested area and PIN code. Edit if necessary.");
      }
    } catch {
      if (!controller.signal.aborted || query.current === controller)
        message("Area lookup unavailable. Type it manually.");
    } finally {
      clearTimeout(timeout);
      lookup(false);
    }
  }
  function useCenter() {
    const pos = map.current.getCenter().wrap();
    track(false);
    move(pos.lat, pos.lng);
    message("Map centre selected.");
  }
  const label =
    area.trim() || (pin ? pin.lat.toFixed(4) + ", " + pin.lng.toFixed(4) : "");
  return (
    <dialog
      ref={dialog}
      className="geo-dialog"
      aria-labelledby="geo-heading"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="geo-head">
        <h2 id="geo-heading">Delivery location</h2>
        <button aria-label="Close location" onClick={close}>
          ✕
        </button>
      </div>
      <Clock />
      <p>
        Tap the map or use your device. Live updates stop when you close or
        confirm.
      </p>
      <button
        className="geo-primary"
        onClick={() => {
          if (!live) {
            setPin(null);
            setArea("");
          }
          track(!live);
        }}
      >
        {live ? "Stop live updates" : "Detect my location"}
      </button>
      <p role="status">{note}</p>
      <div ref={target} className="geo-map" aria-label="Delivery map" />
      {mapError && (
        <small>
          Some map tiles are unavailable. You can still enter your area.
        </small>
      )}
      <div className="geo-row">
        {loaded && <button onClick={useCenter}>Pin map centre</button>}
        {pin && (
          <button
            disabled={looking}
            onClick={() => {
              track(false);
              findArea();
            }}
          >
            {looking ? "Looking up…" : "Find area near pin"}
          </button>
        )}
      </div>
      {pin && (
        <div className="geo-row">
          <small>
            {pin.lat}, {pin.lng}
          </small>
          <button
            onClick={() => {
              track(false);
              query.current?.abort();
              setPin(null);
              message("");
            }}
          >
            Remove pin
          </button>
        </div>
      )}
      <label>
        Area, city or PIN code
        <input
          value={area}
          disabled={looking}
          maxLength={150}
          onChange={(e) => {
            track(false);
            setArea(e.target.value);
          }}
          placeholder="Type your delivery area"
        />
      </label>
      <small>
        OpenStreetMap provides the map tiles. Find area sends rounded
        coordinates to Nominatim. Confirm only a pin that matches your address.
      </small>
      <button
        className="geo-primary"
        disabled={!label || looking}
        onClick={() => confirm({ pin, area: area.trim(), label })}
      >
        Confirm location
      </button>
      {initial && (
        <button onClick={() => confirm(null)}>Clear selection</button>
      )}
    </dialog>
  );
}
