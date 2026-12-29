import React, { useState } from "react";
import Saathi from "./Saathi";
import "./settlements.css";

const amount = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});
const money = (paise) => amount.format(paise / 100);
const date = (time) =>
  new Date(time).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const titles = {
  Settled: "Record payout",
  Refunded: "Record refund",
  Recovered: "Record recovery",
};

function Entry({ row, action, busy, seller }) {
  const [kind, choose] = useState("");
  const { state, gross, fee, net, bps, history } = row;
  const actions =
    {
      Pending: ["Settled", "Refunded"],
      Settled: ["Refunded"],
      "Recovery due": ["Recovered"],
      "No payout": ["Refunded"],
    }[state] || [];
  const total = kind === "Refunded" ? gross : net;
  function record(e) {
    e.preventDefault();
    const reference = e.currentTarget.elements.reference?.value.trim() || "";
    if (
      !confirm(
        titles[kind] +
          " of " +
          money(total) +
          " for " +
          row.farm +
          (row.test ? "? Save this simulation only?" : "? Confirm the external transaction has already completed.") +
          " This entry is permanent. No money will move.",
      )
    )
      return;
    action(
      "settlements",
      { order: row.order, seller: row.seller, test: row.test, kind, reference },
      () => choose(""),
    );
  }
  return (
    <article className="kc-box payout">
      <div className="payout-head">
        <div>
          <b>
            {row.farm}{!seller && " · " + row.seller.slice(-6)} · #{row.order.slice(-8)}
          </b>
          <p>{date(row.date)}</p>
        </div>
        <span className={state === "Recovery due" ? "kc-low" : ""}>
          {state}
        </span>
      </div>
      {bps == null ? (
        <p>{money(gross)} gross · No historic commission rate recorded.</p>
      ) : (
        <p>
          Gross {money(gross)} − {bps / 100}% commission ({money(fee)}) ={" "}
          {money(net)} farmer share
        </p>
      )}
      {state === "Awaiting delivery" && (
        <p>Estimate only. Becomes payable on delivery.</p>
      )}
      {["Cancelled", "Refunded", "Recovery due", "Recovered"].includes(
        state,
      ) && (
        <p>
          Excluded from earnings and commission.
          {state === "Recovery due" &&
            " Recover " + money(net) + " from this farmer."}
        </p>
      )}
      {history.map((e) => (
        <p key={e.kind} className="payout-event">
          {e.kind} · {money(e.amount)} · {date(e.at)} · {e.reference}
        </p>
      ))}
      {!seller && (
        <div className="payout-controls">
          {actions.map((k) => (
            <button
              key={k}
              disabled={busy}
              className={k === "Settled" ? "kc-primary" : ""}
              onClick={() => choose(k)}
            >
              {titles[k]}
            </button>
          ))}
        </div>
      )}
      {!seller && actions.includes(kind) && (
        <form onSubmit={record}>
          <p>
            {row.test
              ? "Simulation only."
              : "Record a completed external transaction."}{" "}
            {titles[kind]} · {money(total)}. No funds move here.
          </p>
          {kind === "Refunded" && (
            <p>
              This reverses the entire farmer subtotal and commission. Stock is
              unchanged.
            </p>
          )}
          <p>{row.test ? "A test reference will be generated automatically." : "An internal receipt ID is generated automatically if you leave the reference blank. Keep proof of payment separately."}</p>
          <div className="payout-controls" key={kind}>
            {!row.test && <input
              name="reference"
              aria-label="Transaction reference"
              pattern=".*\S.*"
              minLength={3}
              maxLength={80}
              placeholder="Optional UTR or receipt"
            />}
            <button className="kc-primary" disabled={busy}>
              Confirm record
            </button>
            <button type="button" disabled={busy} onClick={() => choose("")}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </article>
  );
}

export default function Settlements({ admin, action, busy }) {
  const [test, mode] = useState(false);
  const [farm, select] = useState("");
  const [status, filter] = useState("");
  const { seller, commissionBps, shares } = admin;
  const farms = new Map(shares.map((r) => [r.seller, r.farm]));
  const rows = shares.filter(
    (r) => r.test === test && (!farm || r.seller === farm),
  );
  const visible = rows.filter((r) => !status || r.state === status);
  const sum = (field, ...states) =>
    rows.reduce((n, r) => n + (states.includes(r.state) ? r[field] : 0), 0);
  const earned = ["Settled", "Pending", "No payout"];
  const stats = [
    ["Pending payout", sum("net", "Pending")],
    ["Settled · net", sum("net", "Settled")],
    ["Platform commission", sum("fee", ...earned)],
    ["Recovery due", sum("net", "Recovery due")],
  ];
  function update(e) {
    e.preventDefault();
    const bps = Math.round(e.currentTarget.elements.rate.valueAsNumber * 100);
    if (
      bps !== commissionBps &&
      confirm(
        "Apply " +
          bps / 100 +
          "% commission to future checkouts for all farms?",
      )
    )
      action("commission", { bps });
  }
  return (
    <div className="payout-report">
      <div className="kc-box">
        <h2>Current commission · {commissionBps / 100}%</h2>
        {!seller && (
          <form className="payout-controls" onSubmit={update}>
            <label>
              New rate (%){" "}
              <input
                key={commissionBps}
                required
                type="number"
                name="rate"
                min="0"
                max="100"
                step="0.01"
                defaultValue={commissionBps / 100}
              />
            </label>
            <button className="kc-primary" disabled={busy}>
              Save rate
            </button>
          </form>
        )}
        <p>
          Rates apply at checkout. Only delivered farmer products count towards
          earnings.
        </p>
      </div>
      <div className="payout-controls">
        {["Cash on delivery", "Razorpay test"].map((name, i) => (
          <button
            key={name}
            aria-pressed={Boolean(i) === test}
            className={Boolean(i) === test ? "kc-primary" : ""}
            onClick={() => {
              mode(Boolean(i));
              filter("");
              select("");
            }}
          >
            {name}
          </button>
        ))}
        {!seller && (
          <select
            aria-label="Farmer"
            value={farm}
            onChange={(e) => {
              select(e.target.value);
              filter("");
            }}
          >
            <option value="">All farmers</option>
            {[...farms].map(([id, name]) => (
              <option key={id} value={id}>
                {name} · {id.slice(-6)}
              </option>
            ))}
          </select>
        )}
      </div>
      <p>
        {test
          ? "Test records only. No real payments or payouts."
          : "Manual records only. Verify cash collection and transfers separately."}
      </p>
      <Saathi key={String(test)+farm} finance={{rows,rate:commissionBps/100,test,stats:Object.fromEntries(stats)}}/>
      <div className="kc-stats">
        {stats.map(([label, value]) => (
          <div key={label} className="kc-box">
            {label}
            <strong>{money(value)}</strong>
          </div>
        ))}
      </div>
      <p>
        Delivered after refunds · {money(sum("gross", ...earned))} gross ·{" "}
        {money(sum("net", ...earned))} farmer earnings
      </p>
      <div className="payout-controls">
        <h2>History</h2>
        <select
          value={status}
          aria-label="Filter history"
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All statuses</option>
          {[...new Set(rows.map((r) => r.state))].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      {!visible.length && (
        <div className="kc-box">
          No matching farmer orders. Store-owned products do not earn farmer
          commissions.
        </div>
      )}
      {visible.map((row) => (
        <Entry
          key={row.order + row.seller}
          {...{ row, seller, action, busy }}
        />
      ))}
    </div>
  );
}
