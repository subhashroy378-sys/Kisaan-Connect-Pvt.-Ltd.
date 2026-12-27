import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import Store from "./Store";
import { categories } from "./Catalog";
import { startMotion } from "./motion";
import "./style.css";
import "./responsive.css";

async function api(path, body) {
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (!res.ok) throw Error((await res.text()).slice(0, 150));
  return res.headers.get("content-type")?.includes("json") ? res.json() : null;
}
const fields = (form) => Object.fromEntries(new FormData(form));
const guest = { cart: [], wishlist: [] };
let timer;
function App({ initial, account }) {
  const [data, setData] = useState(initial),
    [user, setUser] = useState(account);
  const [basket, setBasket] = useState(
    () =>
      account || JSON.parse(localStorage.getItem("guest") || "null") || guest,
  );
  const [panel, setPanel] = useState(""),
    [menu, setMenu] = useState(false),
    [message, say] = useState(""),
    [busy, setBusy] = useState(false),
    [admin, setAdmin] = useState(null);
  const [orderKey, setKey] = useState("");
  const { cart, wishlist } = basket;
  const items = cart
    .map((i) => ({ ...data.products.find((p) => p.id === i.sku), ...i }))
    .filter((i) => i.name);
  const total = items.reduce((s, i) => s + i.qty * i.price, 0);
  function notify(text) {
    clearTimeout(timer);
    say(text);
    timer = setTimeout(() => say(""), 3200);
  }
  async function run(fn) {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  }
  function open(p) {
    setMenu(false);
    setPanel(
      !user && ["orders", "checkout", "account"].includes(p) ? "login" : p,
    );
  }
  useEffect(() => {
    startMotion();
  }, []);
  useEffect(() => {
    document.body.style.overflow = panel ? "hidden" : "";
    function escape(e) {
      if (e.key === "Escape") {
        setMenu(false);
        setPanel("");
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [panel]);
  function save(next, text) {
    run(async () => {
      if (user) await api("basket", next);
      else localStorage.setItem("guest", JSON.stringify(next));
      setBasket(next);
      if (text) notify(text);
    });
  }
  function add(sku, delta = 1) {
    const qty = (cart.find((i) => i.sku === sku)?.qty || 0) + delta;
    if (qty > 99) return notify("Maximum 99 units");
    const next = cart.filter((i) => i.sku !== sku);
    if (qty > 0) next.push({ sku, qty });
    save({ cart: next, wishlist }, delta > 0 ? "Added to cart" : "");
  }
  function wish(id) {
    save({
      cart,
      wishlist: wishlist.includes(id)
        ? wishlist.filter((x) => x !== id)
        : [...wishlist, id],
    });
  }
  function contact(e) {
    e.preventDefault();
    const form = e.currentTarget;
    run(async () => {
      await api("contact", fields(form));
      form.reset();
      notify("Message received");
    });
  }
  function authenticate(e) {
    e.preventDefault();
    const values = fields(e.currentTarget);
    run(async () => {
      await api("auth/" + panel, values);
      const me = await api("me");
      const merged = new Map(me.cart.map((i) => [i.sku, i.qty]));
      for (const i of cart)
        merged.set(i.sku, Math.min(99, (merged.get(i.sku) || 0) + i.qty));
      const next = {
        cart: [...merged].map(([sku, qty]) => ({ sku, qty })),
        wishlist: [...new Set([...me.wishlist, ...wishlist])],
      };
      await api("basket", next);
      localStorage.removeItem("guest");
      setUser(me);
      setBasket(next);
      setPanel(next.cart.length ? "cart" : "account");
    });
  }
  async function manage(path, body) {
    if (path) await api("admin/" + path, body);
    setAdmin(await api("admin"));
    open("admin");
  }
  function checkout(e) {
    e.preventDefault();
    const values = fields(e.currentTarget);
    run(async () => {
      const order = await api("orders", { ...values, total, key: orderKey });
      setUser({ ...user, orders: [order, ...user.orders] });
      setBasket({ cart: [], wishlist });
      open("orders");
      notify("Order placed · Pay on delivery");
    });
  }
  return (
    <>
      <Store
        {...{
          data,
          add,
          user,
          contact,
          menu,
          setMenu,
          open,
          notify,
          wish,
          wishlist,
          count: cart.reduce((s, i) => s + i.qty, 0),
        }}
      />
      {data.demo && <div className="demo">Demo catalog · No deliveries</div>}
      {panel === "cart" && (
        <>
          <div className="overlay open" onClick={() => open("")} />
          <div className="cart-panel open">
            <div className="panel-header">
              <h2>🛒 Your Cart</h2>
              <button className="panel-close" onClick={() => open("")}>
                ✕
              </button>
            </div>
            <div className="cart-items">
              {!items.length && "Your cart is empty"}
              {items.map((i) => (
                <div key={i.sku} className="cart-item">
                  <img className="cart-item-img" src={i.img} alt="" />
                  <div className="cart-item-info">
                    {i.name}
                    <div className="cart-item-price">₹{i.qty * i.price}</div>
                  </div>
                  <div className="qty-control">
                    <button
                      className="qty-btn minus"
                      onClick={() => add(i.sku, -1)}
                    >
                      −
                    </button>
                    {i.qty}
                    <button className="qty-btn" onClick={() => add(i.sku)}>
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="cart-footer">
              <div className="cart-total-row">Total ₹{total}</div>
              <button
                disabled={!total || busy}
                className="checkout-btn"
                onClick={() => {
                  setKey(crypto.randomUUID());
                  open("checkout");
                }}
              >
                Proceed to checkout
              </button>
            </div>
          </div>
        </>
      )}
      {panel && panel !== "cart" && (
        <div
          className="modal-overlay open"
          onClick={(e) => {
            if (e.target === e.currentTarget) open("");
          }}
        >
          <div role="dialog" aria-modal="true" className="modal" key={panel}>
            <div className="modal-head">
              <h2>
                {
                  {
                    login: "Welcome back",
                    signup: "Create account",
                    orders: "My Orders",
                    checkout: "Checkout",
                    account: user?.name,
                    admin: "Manage store",
                  }[panel]
                }
              </h2>
              <button className="modal-x" onClick={() => open("")}>
                ✕
              </button>
            </div>
            <div className="modal-body">
              {["login", "signup"].includes(panel) && (
                <form onSubmit={authenticate}>
                  {panel === "signup" && (
                    <input name="name" placeholder="Full name" required />
                  )}
                  <input
                    type="email"
                    name="email"
                    placeholder="Email"
                    required
                  />
                  <input
                    name="password"
                    placeholder="Password (8+ characters)"
                    type="password"
                    minLength={8}
                    required
                  />
                  <button className="form-btn" disabled={busy}>
                    {panel === "login" ? "Login" : "Sign up"}
                  </button>
                  <button
                    className="filter-tab"
                    type="button"
                    onClick={() => open(panel === "login" ? "signup" : "login")}
                  >
                    {panel === "login" ? "Create account" : "Back to login"}
                  </button>
                </form>
              )}
              {panel === "account" && (
                <>
                  <p>{user.email}</p>
                  <small>Account ID · {user._id}</small>
                  <button className="form-btn" onClick={() => open("orders")}>
                    My Orders
                  </button>
                  {user.admin && (
                    <button
                      className="form-btn"
                      onClick={() => run(() => manage())}
                    >
                      Admin dashboard
                    </button>
                  )}
                  <button
                    className="filter-tab"
                    onClick={() =>
                      run(async () => {
                        await api("logout", {});
                        location.reload();
                      })
                    }
                  >
                    Logout
                  </button>
                </>
              )}
              {panel === "checkout" && (
                <form onSubmit={checkout}>
                  <textarea
                    name="address"
                    placeholder="Delivery address including PIN"
                    required
                    minLength={8}
                  />
                  <input
                    name="phone"
                    type="tel"
                    pattern="[0-9]{10}"
                    placeholder="10-digit mobile number"
                    required
                  />
                  {items.map((i) => (
                    <p key={i.sku}>
                      {i.name} × {i.qty} · ₹{i.qty * i.price}
                    </p>
                  ))}
                  <strong>Cash on delivery · ₹{total}</strong>
                  <button className="form-btn" disabled={busy}>
                    {data.demo ? "Place demo order" : "Place order"}
                  </button>
                </form>
              )}
              {panel === "orders" && (
                <>
                  {!user.orders.length && "No orders yet."}
                  {user.orders.map((o) => (
                    <Order key={o._id} order={o} />
                  ))}
                  <button
                    className="filter-tab"
                    onClick={() => run(async () => setUser(await api("me")))}
                  >
                    Refresh status
                  </button>
                </>
              )}
              {panel === "admin" && (
                <>
                  <p>{admin.customers} accounts</p>
                  <details>
                    <summary>Add product</summary>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const form = e.currentTarget,
                          v = fields(form);
                        run(async () => {
                          await manage("products", {
                            ...v,
                            price: Number(v.price),
                          });
                          setData(await api("catalog"));
                          form.reset();
                          notify("Product added");
                        });
                      }}
                    >
                      {["name", "unit", "price", "farmer", "img"].map((k) => (
                        <input
                          key={k}
                          name={k}
                          placeholder={k === "img" ? "HTTPS image URL" : k}
                          required
                        />
                      ))}
                      <select name="category">
                        {categories.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                      <button className="form-btn">Add product</button>
                    </form>
                  </details>
                  <h3>Enquiries</h3>
                  {admin.queries.map((q) => (
                    <div className="order-card" key={q._id}>
                      {q.name} · {q.email} · {q.phone}
                      <p>
                        {q.subject} {q.message}
                      </p>
                      {q.resolved ? (
                        "Resolved"
                      ) : (
                        <button
                          className="filter-tab"
                          onClick={() =>
                            run(() => manage("queries/" + q._id, {}))
                          }
                        >
                          Resolve
                        </button>
                      )}
                    </div>
                  ))}
                  <h3>Orders</h3>
                  {admin.orders.map((o) => (
                    <Order
                      key={o._id}
                      order={o}
                      update={(status) =>
                        run(() => manage("orders/" + o._id, { status }))
                      }
                    />
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}
      <div className={"toast " + (message ? "show" : "")} role="status">
        {message}
      </div>
    </>
  );
}
function Order({ order: o, update }) {
  return (
    <div className="order-card">
      <strong>
        #{o._id.slice(-8)} · ₹{o.total} · {o.status}
      </strong>
      <p>{new Date(o.createdAt).toLocaleDateString()} · Cash on delivery</p>
      {o.items.map((i) => (
        <p key={i.sku}>
          {i.name} × {i.qty}
        </p>
      ))}
      <p>
        {o.address} · {o.phone}
      </p>
      {update && (
        <select value={o.status} onChange={(e) => update(e.target.value)}>
          {["Placed", "Packed", "Shipped", "Delivered", "Cancelled"].map(
            (s) => (
              <option key={s}>{s}</option>
            ),
          )}
        </select>
      )}
    </div>
  );
}
const root = createRoot(document.getElementById("root"));
Promise.all([api("catalog"), api("me")])
  .then(([initial, account]) => root.render(<App {...{ initial, account }} />))
  .catch(() =>
    root.render(<p>Store unavailable. Check the API connection and reload.</p>),
  );
