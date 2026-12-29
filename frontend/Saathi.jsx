import React, { useRef, useState, useEffect } from "react";
import { Sprout, X, ArrowUp } from "lucide-react";
import { accounts, findProducts, intent } from "./saathi-model.mjs";
import "./saathi.css";

export default function Saathi({ products, view, finance }) {
  const [open, toggle] = useState(false),
    [messages, set] = useState([]),
    [busy, wait] = useState(false);
  const button = useRef(),
    input = useRef(),
    log = useRef();
  const prompts = finance
    ? [
        "Summary",
        "Pending payout",
        "Commission",
        "Reference",
        "Refund",
        "Recovery due",
      ]
    : ["Under ₹100", "Fresh fruit", "Dairy", "Stock alerts", "Track order"];
  useEffect(() => {
    if (open && window.matchMedia("(pointer:fine)").matches)
      input.current?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, open]);
  function close() {
    toggle(false);
    button.current?.focus({ preventScroll: true });
  }
  async function ask(query) {
    const q = query.trim();
    if (!q || busy) return;
    wait(true);
    input.current.value = "";
    try {
      let text,
        items = [];
      const matched = products && findProducts(q, products);
      const kind = matched ? "results" : await intent(q);
      if (finance) text = accounts(kind, finance);
      else if (matched || ["cheap", "stock"].includes(kind)) {
        items = (
          matched ||
          products
            .filter((p) => p.stock !== 0)
            .sort((a, b) => a.price - b.price)
        ).slice(0, 4);
        text = items.length
          ? "Choose a product to see details."
          : "No matching items at that price.";
      } else
        text =
          {
            orders:
              "Open Orders and sign in to check the delivery status of each order.",
            farm: "In Farmers, select Shop this farm to browse one grower’s products.",
            alert:
              "Sign in and tap Notify me on a sold-out product. Manage your alerts under Account.",
            refund:
              "For a refund, use the Contact section with your order reference. Never share a PIN or OTP.",
          }[kind] ||
          "I can look up products, prices and farmers, or explain order tracking and stock alerts. Try “vegetables under ₹80”.";
      set((old) => [
        ...old.slice(-5),
        { q, text, ids: items.map((p) => p.id) },
      ]);
    } finally {
      wait(false);
    }
  }
  return (
    <div
      className={"saathi" + (finance ? " saathi-finance" : "")}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      }}
    >
      <button
        type="button"
        ref={button}
        className="saathi-launch"
        title="Kisaan Saathi"
        aria-label="Kisaan Saathi"
        aria-expanded={open}
        onClick={() => (open ? close() : toggle(true))}
      >
        <Sprout size={23} />
      </button>
      {open && (
        <section
          className="saathi-window"
          role="dialog"
          aria-label="Kisaan Saathi assistant"
        >
          <div className="saathi-title">
            <Sprout />
            <div>
              <strong>Kisaan Saathi</strong>
              <small>
                {finance ? "Settlement guide" : "Shopping guide"} · On device
              </small>
            </div>
            <button onClick={close} aria-label="Close assistant">
              <X size={19} />
            </button>
          </div>
          <div className="saathi-log" ref={log} aria-live="polite">
            {!messages.length && (
              <div>
                {finance
                  ? "Ask about the selected payment tab and farm. Totals include all statuses."
                  : "What’s on your shopping list? Try a product, farm name or budget."}
              </div>
            )}
            {messages.map(({ q, text, ids }, i) => (
              <div key={i}>
                <div className="saathi-question">{q}</div>
                <div>{text}</div>
                {ids
                  .map((id) => products?.find((p) => p.id === id))
                  .filter(Boolean)
                  .map((p) => (
                    <button
                      className="saathi-item"
                      key={p.id}
                      onClick={() => {
                        close();
                        view(p.id);
                      }}
                    >
                      {p.name} · ₹{p.price}/{p.unit}
                      {p.stock === 0 ? " · Sold out" : ""}
                    </button>
                  ))}
              </div>
            ))}
            {busy && "Checking…"}
          </div>
          <div className="saathi-chips">
            {prompts.map((q) => (
              <button disabled={busy} key={q} onClick={() => ask(q)}>
                {q}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(input.current.value);
            }}
          >
            <input
              ref={input}
              aria-label="Ask Saathi"
              maxLength={180}
              autoComplete="off"
              placeholder="Ask Saathi…"
            />
            <button aria-label="Send question" disabled={busy}>
              <ArrowUp size={18} />
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
