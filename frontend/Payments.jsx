import React from "react";

export async function loadCheckout() {
  if (window.KisaanNativePay === true || window.Razorpay) return;
  await new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = resolve;
    script.onerror = () =>
      reject(Error("Could not load Razorpay. Your cart is saved."));
    document.head.appendChild(script);
  });
}

function nativePay({ key, amount, currency, order_id }) {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    function finish(event) {
      if (event && event.detail?.id !== id) return;
      clearTimeout(timeout);
      window.removeEventListener("kisaan-payment-result", finish);
      // Missing callbacks are reconciled against Razorpay by the server.
      if (!event) return resolve();
      if (event.detail.error) return reject(Error(event.detail.error));
      resolve(event.detail.callback);
    }
    const timeout = setTimeout(() => finish(), 300000);
    window.addEventListener("kisaan-payment-result", finish);
    try {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: "kisaan-payment", id, key, amount, currency, order_id
      }));
    } catch {
      finish();
    }
  });
}

export function pay(options) {
  if (window.KisaanNativePay === true) return nativePay(options);
  return new Promise((resolve) => {
    const checkout = new window.Razorpay({
      ...options,
      name: "Kisaan Connect",
      description: "Test order · No real money",
      theme: { color: "#195d36" },
      retry: { enabled: false },
      handler: resolve,
      modal: { ondismiss: () => resolve() },
    });
    checkout.on("payment.failed", () => {
      resolve();
      checkout.close();
    });
    checkout.open();
  });
}

export function PaymentHistory({ user, enabled, sandbox, busy, refresh }) {
  if (!user.payments?.length) return null;
  return (
    <details className="buyer-box" open={!user.orders.length}>
      <summary style={{ cursor: "pointer" }}>
        Razorpay test history ({user.payments.length})
      </summary>
      {user.payments.map((p) => (
        <div
          key={p.gateway}
          style={{ overflowWrap: "anywhere", marginBlock: 14 }}
        >
          <strong>
            ₹{p.draft.total} · {p.state}
          </strong>
          <p>
            {new Date(p.createdAt).toLocaleString("en-IN")} ·{" "}
            {p.method || "Test"}
            {p.sandbox && " · Simulation only · No store order"}
          </p>
          <small>
            {p.gateway} {p.paymentId}
          </small>
          {enabled && Boolean(p.sandbox) === Boolean(sandbox) && ["Pending", "Processing", "Failed"].includes(p.state) && (
            <div>
              <button
                disabled={busy}
                className="market-action"
                onClick={() => refresh(p.gateway)}
              >
                Check payment
              </button>
            </div>
          )}
          {p.state === "Needs review" && (
            <p>
              Test payment captured, but the listing changed. No order placed.
            </p>
          )}
        </div>
      ))}
    </details>
  );
}
