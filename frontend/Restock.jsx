import React, { createContext, useContext } from "react";
import { Bell, BellRing } from "lucide-react";
export const Alerts = createContext(null);

function expectedDay(date) {
  if (!date || Date.parse(date + "T23:59:59+05:30") < Date.now()) return "";
  return new Date(date).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
  });
}
export function StockNote({ p }) {
  const { user } = useContext(Alerts);
  if (p.stock === 0) {
    const day = expectedDay(p.restockDate);
    return (
      <div className="kc-stock-note">
        Out of stock{day && " · Expected " + day}
      </div>
    );
  }
  if (p.stock > 0 && p.stock <= 5)
    return <div className="kc-stock-note">Only {p.stock} left</div>;
  if (user?.restocks?.some((a) => a.sku === p.id && a.ready))
    return <div className="kc-back">Back in stock</div>;
  return null;
}
export function NotifyButton({ p }) {
  const { user, change, busy } = useContext(Alerts);
  const waiting = user?.restocks?.some((a) => a.sku === p.id && !a.ready);
  const Icon = waiting ? BellRing : Bell;
  return (
    <button
      className="kc-notify"
      disabled={busy}
      aria-pressed={!!waiting}
      aria-label={
        (waiting ? "Cancel alert for " : "Notify me when available: ") + p.name
      }
      onClick={() => change(p.id, !waiting)}
    >
      <Icon size={15} aria-hidden="true" />
      {waiting ? "Cancel alert" : "Notify me"}
    </button>
  );
}
export function AlertList({ data, view }) {
  const { user, change, busy } = useContext(Alerts);
  if (!user?.restocks?.length) return null;
  return (
    <section className="buyer-box">
      <h3>Stock alerts</h3>
      {user.restocks.map((a) => {
        const p = data.products.find((p) => p.id === a.sku);
        return (
          <div className="kc-alert-row" key={a.sku}>
            {p ? (
              <button className="buyer-link" onClick={() => view(a.sku)}>
                {p.name}
              </button>
            ) : (
              "Listing unavailable"
            )}
            <small>
              {a.ready
                ? p?.stock > 0
                  ? "Back in stock"
                  : "Restocked earlier · unavailable now"
                : "Waiting for stock"}
            </small>
            <button
              className="filter-tab"
              disabled={busy}
              onClick={() => change(a.sku, false)}
            >
              {a.ready ? "Dismiss" : "Cancel alert"}
            </button>
          </div>
        );
      })}
    </section>
  );
}
