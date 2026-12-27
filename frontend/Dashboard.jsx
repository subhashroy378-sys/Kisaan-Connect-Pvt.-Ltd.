import React, { useState } from "react";
import { categories } from "./Catalog";
import logo from "./logo7884.png";
import "./dashboard.css";

const stages = ["Placed", "Packed", "Shipped", "Delivered", "Cancelled"];
const sections = ["Overview", "Products", "Orders", "Enquiries"];
const money = (n) => "₹" + n.toLocaleString("en-IN");
function Editor({ product, action, cancel, busy }) {
  function submit(e) {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.currentTarget));
    action(
      "products" + (product._id ? "/" + product._id : ""),
      {
        ...v,
        price: Number(v.price),
        stock: Number(v.stock),
        updatedAt: product.updatedAt,
      },
      cancel,
    );
  }
  return (
    <form className="kc-box kc-editor" onSubmit={submit}>
      <h2>{product._id ? "Edit product" : "Add product"}</h2>
      {Object.entries({
        name: "Product name",
        farmer: "Farmer",
        unit: "Unit (kg, litre, pack)",
        price: "Price per unit (₹)",
        stock: "Units in stock",
        img: "Image URL (HTTPS)",
      }).map(([key, label]) => (
        <label key={key}>
          {label}
          <input
            required
            name={key}
            defaultValue={product[key] ?? ""}
            type={
              ["price", "stock"].includes(key)
                ? "number"
                : key === "img"
                  ? "url"
                  : "text"
            }
            min={key === "price" ? 1 : 0}
            max={key === "price" ? 100000 : 1000000}
            maxLength={key === "img" ? 1000 : 120}
            pattern={key === "img" ? "https://.+" : undefined}
          />
        </label>
      ))}
      <label>
        Category
        <select name="category" defaultValue={product.category}>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <div>
        <button className="kc-primary" disabled={busy}>
          Save product
        </button>{" "}
        <button type="button" onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
export default function Dashboard({ admin, data, busy, action, close, Order }) {
  const [tab, setTab] = useState("Overview"),
    [editing, edit] = useState(null),
    [query, search] = useState(""),
    [filter, select] = useState("All");
  const { orders, queries, customers } = admin;
  const products = data.products;
  const low = products.filter((p) => p.stock != null && p.stock <= 5);
  const sold = orders.filter((o) => o.status === "Delivered");
  const stats = [
    ["Delivered sales", money(sold.reduce((a, o) => a + o.total, 0))],
    [
      "Open orders",
      orders.filter((o) => stages.slice(0, 3).includes(o.status)).length,
    ],
    ["Accounts", customers],
    ["Low or sold out", low.length],
  ];
  const visible = products.filter(
    (p) =>
      [p.name, p.farmer, p.category]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      (filter === "All" ||
        (filter === "Untracked" ? p.stock == null : low.includes(p))),
  );
  function go(t) {
    setTab(t);
    edit(null);
    search("");
    select("All");
  }
  return (
    <div
      className="kc"
      role="dialog"
      aria-label="Store dashboard"
      aria-modal="true"
    >
      <aside>
        <div>
          <img src={logo} alt="" />
          Kisaan Connect
        </div>
        {sections.map((t) => (
          <button aria-current={tab === t} key={t} onClick={() => go(t)}>
            {t}
          </button>
        ))}
        <button onClick={close}>← Store</button>
      </aside>
      <main key={tab}>
        <header>
          <div>
            <small>{data.demo ? "DEMO STORE" : "STORE ADMIN"}</small>
            <h1>{tab}</h1>
          </div>
          <button
            disabled={busy}
            onClick={() => {
              edit(null);
              action();
            }}
          >
            Refresh
          </button>
        </header>
        {tab === "Overview" && (
          <>
            <div className="kc-stats">
              {stats.map(([label, n]) => (
                <div className="kc-box" key={label}>
                  {label}
                  <strong>{n}</strong>
                </div>
              ))}
            </div>
            <div className="kc-pair">
              <div className="kc-box">
                <h2>Order status</h2>
                {stages.map((stage) => {
                  const n = orders.filter((o) => o.status === stage).length;
                  return (
                    <div className="kc-bar" key={stage}>
                      {stage}
                      <progress max={orders.length || 1} value={n} />
                      {n}
                    </div>
                  );
                })}
              </div>
              <div className="kc-box">
                <h2>Stock watch</h2>
                <p>
                  {products.length} products ·{" "}
                  {products.filter((p) => p.stock == null).length} untracked
                </p>
                {low.slice(0, 4).map((p) => (
                  <p key={p.id}>
                    {p.name} · {p.stock} {p.unit} left
                  </p>
                ))}
                <button className="kc-primary" onClick={() => go("Products")}>
                  Manage products →
                </button>
              </div>
            </div>
            <h2>Recent orders</h2>
            {!orders.length && "No orders yet."}
            {orders.slice(0, 5).map((o) => (
              <button
                className="kc-row"
                key={o._id}
                onClick={() => go("Orders")}
              >
                <b>#{o._id.slice(-8)}</b>
                {o.items.map((i) => i.name).join(", ")}
                <span>{o.status}</span>
                {money(o.total)}
              </button>
            ))}
          </>
        )}
        {tab === "Products" &&
          (editing ? (
            <Editor
              product={editing}
              {...{ action, busy }}
              cancel={() => edit(null)}
            />
          ) : (
            <>
              <div className="kc-tools">
                <input
                  placeholder="Search product or farmer"
                  aria-label="Search inventory"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                <select
                  aria-label="Stock filter"
                  value={filter}
                  onChange={(e) => select(e.target.value)}
                >
                  <option>All</option>
                  <option>5 or fewer</option>
                  <option>Untracked</option>
                </select>
                <button className="kc-primary" onClick={() => edit({})}>
                  + Add product
                </button>
              </div>
              {!visible.length && "No products found."}
              {visible.map((p) => (
                <div className="kc-row" key={p.id}>
                  <img
                    src={p.img}
                    alt=""
                    onError={(e) => {
                      e.currentTarget.src = logo;
                    }}
                  />
                  <div>
                    <b>{p.name}</b>
                    <p>
                      {p.farmer} · {money(p.price)}/{p.unit}
                    </p>
                  </div>
                  <span className={low.includes(p) ? "kc-low" : ""}>
                    {p.stock == null
                      ? "Untracked"
                      : p.stock
                        ? p.stock + " " + p.unit + " left"
                        : "Sold out"}
                  </span>
                  <div>
                    <button onClick={() => edit(p)}>Edit</button>{" "}
                    <button
                      className="kc-delete"
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            "Delete " +
                              p.name +
                              " from the store and carts? Past orders will be kept.",
                          )
                        )
                          action("products/" + p._id + "/delete", {
                            updatedAt: p.updatedAt,
                          });
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </>
          ))}
        {tab === "Orders" && (
          <>
            <select
              aria-label="Filter orders"
              value={filter}
              onChange={(e) => select(e.target.value)}
            >
              {["All", ...stages].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <p>Delivered and cancelled orders are final.</p>
            {orders
              .filter((o) => filter === "All" || filter === o.status)
              .map((o) => (
                <Order
                  key={o._id}
                  order={o}
                  update={(status) => {
                    if (
                      !["Cancelled", "Delivered"].includes(status) ||
                      confirm("Mark this order " + status + "? This is final.")
                    )
                      action("orders/" + o._id, { status });
                  }}
                />
              ))}
          </>
        )}
        {tab === "Enquiries" && (
          <>
            <p>{queries.filter((q) => !q.resolved).length} open enquiries</p>
            {queries.map((q) => (
              <div className="kc-box" key={q._id}>
                <b>{q.subject || q.name}</b>
                <p>
                  {q.name} · {q.email} · {q.phone}
                </p>
                <p>{q.message}</p>
                {q.resolved ? (
                  "Resolved"
                ) : (
                  <button onClick={() => action("queries/" + q._id, {})}>
                    Resolve
                  </button>
                )}
              </div>
            ))}
          </>
        )}
      </main>
    </div>
  );
}
