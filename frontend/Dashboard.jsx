import BulkStock from "./BulkStock";
import Settlements from "./Settlements";
import { Applications, PhotoField } from "./Farm";
import React, { useState } from "react";
import { categories } from "./Catalog";
import logo from "./logo7884.png";
import "./dashboard.css";

const stages = ["Placed", "Packed", "Shipped", "Delivered", "Cancelled"];

const money = (n) => "₹" + n.toLocaleString("en-IN");
function Editor({ product, action, cancel, busy, farm }) {
  const [upload, setUpload] = useState(""),
    [reading, setReading] = useState(false);
  const [soldOut,setSoldOut]=useState(product.stock===0);
  function submit(e) {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.currentTarget));
    action(
      "products" + (product._id ? "/" + product._id : ""),
      {
        ...v,
        upload,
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
        ...(!farm && !product.seller ? { farmer: "Farmer" } : {}),
        unit: "Unit (kg, litre, pack)",
        price: "Price per unit (₹)",
        stock: "Units in stock (0 to enable alerts)",
      }).map(([key, label]) => (
        <label key={key}>
          {label}
          <input
            required
            name={key}
            onChange={key==="stock"?e=>setSoldOut(e.target.value==="0"):undefined}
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
      {soldOut && <label>Expected restock (optional, IST)
        <input type="date" name="restockDate" defaultValue={product.restockDate||""}/>
      </label>}
      <label style={{gridColumn:"1 / -1"}}>Product description
        <textarea name="description" rows={3} maxLength={1200}
          style={{display:"block",width:"100%",padding:12,font:"inherit",borderRadius:10}}
          defaultValue={product.description || ""} placeholder="Variety, growing method and storage advice" />
      </label>
      <PhotoField {...{ product, setUpload, setReading }} />
      <label>
        Category
        <select name="category" defaultValue={product.category}>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <div>
        <button className="kc-primary" disabled={busy || reading}>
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
  const seller = admin.seller;
  const sections = seller
    ? ["Overview", "Products", "Orders", "Earnings"]
    : ["Overview", "Products", "Orders", "Farmers", "Settlements", "Enquiries"];
  const products = seller
    ? data.products.filter((p) => p.seller === seller)
    : data.products;
  const low = products.filter((p) => p.stock != null && p.stock <= 5);
  const sold = orders.filter((o) => o.status === "Delivered" && !o.payment);
  const stats = [
    ["Gross delivered sales", money(sold.reduce((a, o) => a + o.total, 0))],
    [
      "Open orders",
      orders.filter((o) => stages.slice(0, 3).includes(o.status)).length,
    ],
    seller ? ["Delivered orders", sold.length] : ["Accounts", customers],
    ["Low or sold out", low.length],
  ];
  const visible = products.filter(
    (p) =>
      [p.name, p.farmer, p.category]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      (filter === "All" ||
        (filter === "Sold out" ? p.stock===0 : filter === "Untracked" ? p.stock == null : low.includes(p))),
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
            <small>
              {seller
                ? admin.farm.name + " · FARMER"
                : data.demo
                  ? "DEMO STORE"
                  : "STORE ADMIN"}
            </small>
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
                    {p.name} · {p.stock} left · {p.unit} each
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
                <span>{o.payment && "Test · "}{o.status}</span>
                {money(o.total)}
              </button>
            ))}
          </>
        )}
        {tab === "Products" &&
          (editing ? (
            <Editor
              farm={admin.farm}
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
                  <option>Sold out</option>
                  <option>Untracked</option>
                </select>
                <button className="kc-primary" onClick={() => edit({})}>
                  + Add product
                </button>
              </div>
              {!seller && (
                <div className="kc-box">
                  <button type="button" className="kc-primary" disabled={busy}
                    onClick={() => {
                      if (window.confirm("Restore missing products from the previous website? They will appear as sold out until you set their stock. Existing and archived listings will stay unchanged."))
                        action("restore-products", {}, () => { search(""); select("All"); });
                    }}>
                    Restore previous products
                  </button>
                  <p>Restore up to 15 listings with their original prices and photos. Review each listing and edit its stock before selling.</p>
                  <BulkStock {...{ products, action, busy }} />
                </div>
              )}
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
                    <small style={{display:"block"}}>{admin.inventory?.[p.id]?.waiting||0} waiting {p.stock===0 && p.restockDate && " · Expected "+p.restockDate}</small>
                    {!!admin.inventory?.[p.id]?.history.length && <details>
                      <summary>Stock history</summary>
                      {admin.inventory[p.id].history.slice().reverse().map((h,i)=>
                        <p key={i}>{new Date(h.at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST · {h.reason} {h.quantity}</p>)}
                    </details>}
                    <p>
                      {p.farmer} · {money(p.price)}/{p.unit}
                    </p>
                  </div>
                  <span className={low.includes(p) ? "kc-low" : ""}>
                    {p.stock == null
                      ? "Untracked"
                      : p.stock
                        ? p.stock + " left"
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
                  update={
                    seller
                      ? null
                      : (status) => {
                          if (
                            !["Cancelled", "Delivered"].includes(status) ||
                            confirm(
                              "Mark this order " + status + "? This is final.",
                            )
                          )
                            action("orders/" + o._id, { status });
                        }
                  }
                />
              ))}
          </>
        )}
        {tab === "Farmers" && (
          <Applications sold={sold} farms={admin.farms} {...{ action, busy }} />
        )}
        {(tab === "Earnings" || tab === "Settlements") && (
          <Settlements {...{admin,action,busy}} />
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
                {q.alertStatus && <p><small>{q.alertStatus}</small></p>}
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
