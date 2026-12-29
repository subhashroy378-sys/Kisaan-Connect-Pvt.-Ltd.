import React, { useRef, useState, useEffect } from "react";
import { ChevronRight, X, ArrowUp } from "lucide-react";
import { accounts, findProducts, intent } from "./saathi-model.mjs";
import avatar from "./logo40028.png";
import "./saathi.css";

export default function Saathi({ products, view, finance }) {
  const [open, toggle] = useState(false),
    [messages, set] = useState([]),
    [busy, wait] = useState(false);
  const button = useRef(),
    session = useRef(0),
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
    : messages.at(-1)?.ids.length
      ? ["Cheapest", "Total cost", "Dairy"]
      : ["Under ₹100", "Fruit", "Dairy"];
  useEffect(() => {
    if (open && window.matchMedia("(pointer:fine)").matches)
      input.current?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, open]);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const el = button.current.parentElement;
    function fit() {
      el.style.setProperty("--saathi-width", viewport.width + "px");
      el.style.setProperty(
        "--saathi-right",
        Math.max(0, innerWidth - viewport.width - viewport.offsetLeft) + "px",
      );
      el.classList.toggle(
        "saathi-compact",
        viewport.height < 460 || viewport.width < 300,
      );
      el.style.setProperty("--saathi-height", viewport.height + "px");
      el.style.setProperty(
        "--saathi-offset",
        Math.max(0, innerHeight - viewport.height - viewport.offsetTop) + "px",
      );
    }
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  }, []);
  function close() {
    session.current += 1;
    set([]);
    wait(false);
    toggle(false);
    button.current?.focus({ preventScroll: true });
  }
  async function ask(query) {
    const q = query.trim();
    if (!q || busy) return;
    const requestSession = session.current;
    wait(true);
    input.current.value = "";
    try {
      let text,
        items = [];
      const last =
        messages
          .at(-1)
          ?.ids.map((id) => products?.find((p) => p.id === id))
          .filter(Boolean) || [];
      const previous = last.filter((p) => p.stock !== 0);
      const follow =
        last.length &&
        /^(which (one )?is (the )?cheapest|cheapest|cheaper|lowest price|total cost|total|what[’']?s the total|how much altogether)[?.!]*$/i.test(
          q,
        );
      const matched = products && findProducts(q, products);
      const kind = matched ? "results" : await intent(q);
      if (requestSession !== session.current) return;
      if (finance) text = accounts(kind, finance);
      else if (follow) {
        if (!previous.length)
          text = "Those items are sold out. Try another category.";
        else if (/total|altogether/i.test(q)) {
          text =
            "One unit of each available item comes to ₹" +
            previous.reduce((n, p) => n + p.price, 0) +
            " before delivery.";
        } else {
          const cheapest = previous.reduce((a, b) =>
            a.price <= b.price ? a : b,
          );
          items = [cheapest];
          text =
            cheapest.name +
            " has the lowest listed price in that selection. Pack sizes can vary.";
        }
      } else if (matched || ["cheap", "stock"].includes(kind)) {
        const choices =
          matched ||
          products
            .filter((p) => p.stock !== 0)
            .sort((a, b) => a.price - b.price);
        const available = choices.filter((p) => p.stock !== 0);
        items = (available.length ? available : choices).slice(0, 3);
        text = !choices.length
          ? "No matches at that price. Try a higher budget or another category."
          : !available.length
            ? "Sold out for now. Open the product to request a restock alert."
            : available.length === 1
              ? "I found " +
                items[0].name +
                " from " +
                items[0].farmer +
                ". It’s in stock."
              : "I found " +
                available.length +
                " options in stock. " +
                (available.length > 3
                  ? "Here are the three lowest prices."
                  : "Prices start at ₹" + items[0].price + ".");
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
      if (requestSession === session.current) wait(false);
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
        aria-label={open ? "Close Kisaan Saathi" : "Kisaan Saathi"}
        aria-expanded={open}
        onClick={() => (open ? close() : toggle(true))}
      >
        {open ? <X size={24} /> : <img src={avatar} alt="" />}
      </button>
      {open && (
        <section
          className="saathi-window"
          role="dialog"
          aria-label="Kisaan Saathi assistant"
        >
          <div className="saathi-title">
            <img src={avatar} alt="" />
            <div>
              <strong>Kisaan Saathi</strong>
              <small>
                {finance ? "Settlement guide" : "Shopping guide"} · AI assistant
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
                  : "Namaste! I’m Saathi. Tell me what you need and your budget, like “vegetables under ₹80”."}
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
                      <img
                        src={p.img}
                        alt=""
                        onError={(e) => (e.currentTarget.src = avatar)}
                      />
                      <span>
                        <b>{p.name}</b>
                        <small>{p.stock === 0 ? "Sold out" : p.farmer}</small>
                      </span>
                      <strong>
                        ₹{p.price}
                        <small>/ {p.unit}</small>
                      </strong>
                      <ChevronRight size={16} />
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
              placeholder={
                finance ? "Ask about settlements…" : "Ask about products…"
              }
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
