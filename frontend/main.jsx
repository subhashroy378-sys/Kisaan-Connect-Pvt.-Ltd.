import {LocationProvider,MapLink} from "./Location";
import { loadCheckout, pay, PaymentHistory } from "./Payments";
import { Login, Security } from "./Access";
import { Profile, Delivery, Details, Saved, Updates, Purchase } from "./Customer";
import { FarmApplication } from "./Farm";
import Dashboard from "./Dashboard";
import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {Alerts,AlertList} from "./Restock";
import Saathi from "./Saathi";
import Store from "./Store";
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
  if (!res.ok) throw Object.assign(Error((await res.text()).slice(0, 150)), {status:res.status});
  return res.headers.get("content-type")?.includes("json") ? res.json() : null;
}
const fields = (form) => Object.fromEntries(new FormData(form));
const guest = { cart: [], wishlist: [] };
let timer;
function App({ initial, account, options }) {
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
  const [sku, selectProduct] = useState(null);
  const product = data.products.find(p => p.id === sku);
  function view(id) { selectProduct(id); open("details"); }
  const [orderKey, setKey] = useState("");
  const available = new Set(data.products.map((p) => p.id));
  const cart = basket.cart.filter((i) => available.has(i.sku)),
    wishlist = basket.wishlist.filter((id) => available.has(id));
  const items = cart
    .map((i) => ({ ...data.products.find((p) => p.id === i.sku), ...i }))
    .filter((i) => i.name);
  const total = items.reduce((s, i) => s + i.qty * i.price, 0);
  const shortage = items.some(i => i.stock != null && i.qty > i.stock);
  const [stockNote, setStockNote] = useState("");
  useEffect(() => {
    if (panel !== "cart") return;
    let active = true, checking = false;
    async function refresh() {
      if (checking || document.hidden) return;
      checking = true;
      try {
        const current = await api("catalog");
        if (active) {
          setData(current);
          setStockNote("");
        }
      } catch {
        if (active) setStockNote("Stock check failed. Reconnect and reopen your cart.");
      } finally {
        checking = false;
      }
    }
    refresh();
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [panel]);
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
      if (e.key === "Escape" && !e.defaultPrevented) {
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
    const stock = data.products.find((p) => p.id === sku)?.stock;
    if (delta > 0 && stock != null && qty > stock)
      return notify("Only " + stock + " available");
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
  async function authenticate(mode, values) {
      await api("auth/" + mode, values);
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
  }
  async function manage(path, body, role = "admin") {
    const result = path && await api(role + "/" + path, body);
    const [stats, catalog] = await Promise.all([api(role), api("catalog")]);
    if (path?.startsWith("farms/")) {
      const me = await api("me");
      setUser(me);
      setBasket(me);
      notify("Farmer details updated");
    }
    setAdmin(stats);
    setData(catalog);
    open("admin");
    if (path === "bulk-stock")
      notify(result.updated + " stock quantities updated" + (result.skipped ? " · " + result.skipped + " changed elsewhere, review again" : " · Prices unchanged"));
    if (path === "restore-products")
      notify(result.added + " products restored · " + result.skipped + " skipped");
  }
  function saveCustomer(path, values, message, destination) {
    run(async () => {
      await api("customer/" + path, values);
      setUser(await api("me"));
      if (path !== "profile") setData(await api("catalog"));
      if (destination) open(destination);
      notify(message);
    });
  }
  // Only refresh orders in the background to preserve unsaved edits.
  useEffect(() => {
    if (!user?._id) return;
    let active = true;
    const known = new Map(user.orders.map(o => [o._id, o.status]));
    async function poll() {
      if (document.hidden) return;
      try {
        const current = await api("me");
        if (!active || current?._id !== user._id) return;
        if(JSON.stringify(current.restocks)!==JSON.stringify(user.restocks)){
          const catalog=await api("catalog");
          if(!active)return;
          setData(catalog);
          setUser(old=>old && {...old,restocks:current.restocks});
          const ready=current.restocks.find(a=>a.ready && catalog.products.some(p=>p.id===a.sku && p.stock>0));
          if(ready)notify(catalog.products.find(p=>p.id===ready.sku).name+" is back in stock");
        }
        const changed = current.orders.find(o => known.get(o._id) !== o.status);
        if (!changed) return;
        notify("Order #" + changed._id.slice(-8) + " · " + changed.status);
        setUser(old => old && ({ ...old, orders: current.orders }));
      } catch { /* Retry at the next interval. */ }
    }
    const interval = setInterval(poll, 30000);
    return () => { active = false; clearInterval(interval); };
  }, [user?.orders,user?.restocks]);
  async function showPayments() {
    const me = await api("me");
    setUser(me);
    setBasket(me);
    open("orders");
    api("catalog").then(setData).catch(() => notify("Refresh to update stock"));
  }
  async function confirmPayment(gateway, callback) {
    const result = await api("payments/check", {gateway, callback});
    await showPayments();
    notify(data.paymentSimulation && result.state === "Captured" ? "Test payment successful · No order placed" : result.order ? "Test payment verified · See My Orders" :
      "Test payment: " + result.state + " · See payment history");
  }
  function checkout(e) {
    e.preventDefault();
    const values = fields(e.currentTarget);
    const online = e.nativeEvent.submitter?.value === "razorpay";
    run(async () => {
      const lines = items.map(({ sku, qty, price }) => ({ sku, qty, price }));
      let order;
      try {
        if (online) await loadCheckout();
        order = await api("orders", { ...values, lines, total, key: orderKey,
          payment: online ? "razorpay" : "cod" });
      } catch (error) {
        if (error.status === 409) {
          setBasket(await api("me"));
          open("cart");
        }
        throw error;
      }
      if (online) {
        try {
          const callback = await pay(order);
          await confirmPayment(order.order_id, callback);
        } catch (error) {
          await showPayments();
          notify(error.message + " · Check payment history before retrying");
        }
        return;
      }
      setUser({ ...user, orders: [order, ...user.orders] });
      setBasket({ cart: [], wishlist });
      api("catalog")
        .then(setData)
        .catch(() => notify("Refresh for current stock"));
      open("orders");
      notify("Order placed · Pay on delivery");
    });
  }
  // Surface alerts that arrived while the shopper was away.
  useEffect(()=>{
    const ready=user?.restocks?.find(a=>a.ready && data.products.some(p=>p.id===a.sku && p.stock>0));
    if(ready)notify(data.products.find(p=>p.id===ready.sku).name+" is back in stock · See Account");
  },[user?._id]);
  function changeAlert(sku,subscribe){
    if(!user){open("login");notify("Sign in, then tap Notify me");return;}
    run(async()=>{
      const restocks=await api("restock",{sku,subscribe});
      setUser(old=>old && {...old,restocks});
      const alert=restocks.find(a=>a.sku===sku);
      notify(!alert?"Alert removed":alert.email?"Stock alert saved · Account and email":"Alert saved · Check Account for updates");
    });
  }
  return (
    <Alerts.Provider value={{user,change:changeAlert,busy}}>
      <Store
        {...{
          data,
          view,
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
      {!panel && !menu && <Saathi products={data.products} view={view}/>}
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
              {cart.length < basket.cart.length && <p role="status">Unavailable products were excluded from checkout.</p>}
              {items.map((i) => (
                <div key={i.sku} className="cart-item">
                  <img className="cart-item-img" src={i.img} alt="" />
                  <div className="cart-item-info">
                    <div className="cart-item-name">{i.name}</div>
                    <small>₹{i.price}/{i.unit}</small>
                    {i.stock != null && i.qty > i.stock &&
                      <div className="market-warning">{i.stock ? "Only " + i.stock + " left" : "Sold out"}</div>}
                    <div className="cart-item-price">₹{i.qty * i.price}</div>
                    <button className="market-action" disabled={busy} onClick={() => add(i.sku, -i.qty)}>Remove</button>
                    <button className="market-action" disabled={busy} onClick={() => save({
                      cart: cart.filter(row => row.sku !== i.sku),
                      wishlist: [...new Set([...wishlist, i.sku])]
                    }, "Moved to wishlist")}>Save for later</button>
                  </div>
                  <div className="qty-control">
                    <button
                      className="qty-btn minus" disabled={busy} aria-label={"Decrease " + i.name}
                      onClick={() => add(i.sku, -1)}
                    >
                      −
                    </button>
                    {i.qty}
                    <button className="qty-btn" aria-label={"Increase " + i.name}
                      disabled={busy || i.qty >= (i.stock ?? 99) || i.qty >= 99} onClick={() => add(i.sku)}>
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="cart-footer">
              {(stockNote || shortage) && <p role="alert" className="market-warning">{stockNote || "Reduce the quantity or remove sold-out items."}</p>}
              <div className="cart-total-row">Total ₹{total}</div>
              <button
                disabled={!total || busy || shortage || !!stockNote}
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
      {panel === "admin" && (
        <Dashboard
          {...{ admin, data, busy, Order }}
          close={() => open("")}
          action={(path, body, done) =>
            run(async () => {
              await manage(path, body, admin.seller ? "farmer" : "admin");
              done?.();
            })
          }
        />
      )}
      {panel && panel !== "admin" && panel !== "cart" && (
        <div
          className="modal-overlay open"
          onClick={(e) => {
            if (e.target === e.currentTarget) open("");
          }}
        >
          <div role="dialog" aria-modal="true" className={"modal " + (["orders","saved","details"].includes(panel) ? "buyer-wide" : "")} key={panel}>
            <div className="modal-head">
              <h2>
                {
                  {
                    login: "Welcome back",
                    signup: "Create account",
                    forgot: "Reset password",
                    security: "Account security",
                    apply: "Register your farm",
                    orders: "My Orders",
                    profile: "Profile & addresses",
                    saved: "My wishlist",
                    updates: "Order updates",
                    details: product?.name || "Product details",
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
              {["login","signup","forgot"].includes(panel)&&(
                <Login {...{panel,open,options,authenticate,busy,api,run,notify}}/>
              )}
              {panel==="security"&&user&&(
                <Security {...{options,user,busy,run,api,notify}} refresh={setUser}/>
              )}
              {panel === "apply" && (
                <FarmApplication
                  busy={busy}
                  previous={user.farm}
                  submit={(v) =>
                    run(async () => {
                      await api("farmer/apply", v);
                      setUser(await api("me"));
                      open("account");
                      notify("Application sent");
                    })
                  }
                />
              )}
              {panel === "profile" && <Profile user={user} busy={busy} save={saveCustomer}/>}
              {panel === "saved" && <Saved {...{data,wishlist,wish,view,add}}/>}
              {panel === "updates" && <Updates orders={user.orders} open={open}/>}
              {panel === "details" && <Details {...{product,data,wish,wishlist,add}}/>}
              {panel === "account" && (
                <>
                  <p>{user.email}</p>
                  <AlertList data={data} view={view}/>
                  <small>Account ID · {user._id}</small>
                  <button className="filter-tab" onClick={()=>open("security")}>Account security</button>
                  <button className="filter-tab" onClick={()=>open("profile")}>Profile &amp; addresses</button>
                  <button className="filter-tab" onClick={()=>open("saved")}>My wishlist ({wishlist.length})</button>
                  <button className="filter-tab" onClick={()=>open("updates")}>Order updates</button>
                  <button className="form-btn" onClick={() => open("orders")}>
                    My Orders
                  </button>
                  {user.farm?.status === "Suspended" ? (
                    <p>Selling is suspended. Contact the store administrator.</p>
                  ) : user.farm?.status === "Approved" ? (
                    <button
                      className="form-btn"
                      onClick={() => run(() => manage(null, null, "farmer"))}
                    >
                      Farmer dashboard
                    </button>
                  ) : user.farm?.status === "Pending" ? (
                    <button
                      className="filter-tab"
                      onClick={() => run(async () => setUser(await api("me")))}
                    >
                      Farm pending · Check status
                    </button>
                  ) : (
                    <button
                      className="filter-tab"
                      onClick={() => open("apply")}
                    >
                      {user.farm?.status === "Rejected"
                        ? "Application rejected · Apply again"
                        : "Register as farmer"}
                    </button>
                  )}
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
                  <button type="button" className="market-action" onClick={() => open("cart")} disabled={busy}>← Edit cart</button>
                  <Delivery user={user}/>
                  {items.map((i) => (
                    <p key={i.sku}>
                      {i.name} × {i.qty} {i.unit} {i.farmer && " · " + i.farmer} · ₹
                      {i.qty * i.price}
                    </p>
                  ))}
                  <strong>Cash on delivery · ₹{total}</strong>
                  <button className="form-btn" disabled={busy}>
                    {data.demo ? "Place demo order" : "Place order"}
                  </button>
                  {(data.razorpay || data.paymentSimulation) && <div className="buyer-box">
                    <strong>Razorpay · Test mode</strong>
                    <small>Try UPI, cards or net banking where available. No real money. {data.paymentSimulation ? "Successful tests clear your unchanged cart. No order, delivery or stock change." : "Test orders change local stock."}</small>
                    <button className="filter-tab" type="submit" value="razorpay" disabled={busy}>
                      {busy ? "Please wait…" : "Test online payment · ₹" + total}
                    </button>
                  </div>}
                </form>
              )}
              {panel === "orders" && (
                <>
                  <PaymentHistory user={user} sandbox={data.paymentSimulation} enabled={(data.razorpay || data.paymentSimulation)} busy={busy}
                    refresh={gateway => run(()=>confirmPayment(gateway))}/>
                  {!user.orders.length && "No orders yet."}
                  {user.orders.map((o) => (
                    <Purchase key={o._id} order={o} user={user} busy={busy} save={saveCustomer}/>
                  ))}
                  <button
                    className="filter-tab"
                    onClick={() => run(async () => setUser(await api("me")))}
                  >
                    Refresh status
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      <div className={"toast " + (message ? "show" : "")} role="status">
        {message}
      </div>
    </Alerts.Provider>
  );
}
function Order({ order: o, update }) {
  return (
    <div className="order-card">
      <strong>
        #{o._id.slice(-8)} · ₹{o.total} · {o.status}
      </strong>
      <p>{new Date(o.createdAt).toLocaleDateString()} · {o.payment ? "Razorpay test · No real money" : "Cash on delivery"}</p>
      {o.items.map((i) => (
        <p key={i.sku}>
          {i.name} × {i.qty} {i.unit} {i.farmer && " · " + i.farmer}
        </p>
      ))}
      <p>{o.address && o.address + " · " + o.phone}</p>
      <MapLink pin={o.pin}/>
      {update && (
        <select
          aria-label="Order status"
          disabled={["Delivered", "Cancelled"].includes(o.status)}
          value={o.status}
          onChange={(e) => update(e.target.value)}
        >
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
Promise.all([api("catalog"), api("me"), api("security/options").catch(()=>({}))])
  .then(([initial, account, options]) => root.render(<LocationProvider><App {...{ initial, account, options }} /></LocationProvider>))
  .catch(() =>
    root.render(<p>Store unavailable. Check the API connection and reload.</p>),
  );
