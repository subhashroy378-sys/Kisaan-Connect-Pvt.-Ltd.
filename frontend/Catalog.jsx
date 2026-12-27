import { Score } from "./Customer";
import React, { useState } from "react";
export const categories = ["vegetables", "fruits", "dairy", "grains", "spices"];
export function Search({ add, data }) {
  const [q, set] = useState("");
  const matches = data.products
    .filter((p) =>
      [p.name, p.category, p.farmer].some((v) =>
        v.toLowerCase().includes(q.trim().toLowerCase()),
      ),
    )
    .slice(0, 7);
  return (
    <div
      className="nav-search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) set("");
      }}
    >
      <span className="search-icon">🔍</span>
      <input
        value={q}
        onChange={(e) => set(e.target.value)}
        placeholder="Search products, farmers…"
        aria-label="Search products"
      />
      {q.trim() && (
        <div className="search-drop show">
          {matches.length
            ? matches.map((p) => (
                <button
                  key={p.id}
                  className="search-item"
                  disabled={p.stock === 0}
                  onClick={() => {
                    add(p.id);
                    set("");
                  }}
                >
                  {p.name} · ₹{p.price}/{p.unit}{" "}
                  {p.stock === 0 ? "Sold out" : "+"}
                </button>
              ))
            : "No results found"}
        </div>
      )}
    </div>
  );
}
export function Products({ data, add, wishlist, wish, farm, chooseFarm, view }) {
  const [category, set] = useState("all");
  const items = data.products.filter(
    (p) =>
      (!farm || p.seller === farm) &&
      (category === "saved"
        ? wishlist.includes(p.id)
        : category === "all" || p.category === category),
  );
  return (
    <>
      {data.farmers.some((f) => f.grower) && (
        <div className="center">
          <select
            className="filter-tab"
            aria-label="Filter by farm"
            value={farm}
            onChange={(e) => {
              chooseFarm(e.target.value);
              set("all");
            }}
          >
            <option value="">All farms</option>
            {data.farmers
              .filter((f) => f.grower)
              .map((f) => (
                <option value={f._id} key={f._id}>
                  {f.name} · {f.loc}
                </option>
              ))}
          </select>
        </div>
      )}
      <div className="filter-tabs reveal">
        {["all", ...categories, "saved"].map((c, i) => (
          <button
            key={c}
            className={"filter-tab " + (category === c ? "active" : "")}
            onClick={() => set(c)}
          >
            {
              [
                "All",
                "🥦 Vegetables",
                "🍎 Fruits",
                "🥛 Dairy",
                "🌾 Grains",
                "🌶️ Spices",
                "❤️ Saved",
              ][i]
            }
          </button>
        ))}
      </div>
      <div className="products-grid">
        {items.map((p) => (
          <article className="product-card" key={p.id}>
            <div className="product-img-wrap">
              <img src={p.img} alt={p.name} loading="lazy" role="button" tabIndex={0}
                onClick={()=>view(p.id)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();view(p.id);}}}/>
              <span className="product-badge-tag">{p.badge}</span>
              <button
                className="product-wishlist"
                aria-label={"Save " + p.name}
                aria-pressed={wishlist.includes(p.id)}
                onClick={() => wish(p.id)}
              >
                {wishlist.includes(p.id) ? "❤️" : "🤍"}
              </button>
            </div>
            <div className="product-info">
              <div className="product-category">{p.category}</div>
              <button className="product-name buyer-link" onClick={()=>view(p.id)}>{p.name}</button>
              <Score ratings={data.ratings} sku={p.id}/>
              <div className="product-farmer">👨‍🌾 {p.farmer}</div>
              {p.stock != null && (
                <small>
                  {p.stock
                    ? p.stock + " " + p.unit + " available"
                    : "Out of stock"}
                </small>
              )}
              <div className="product-footer">
                <div>
                  <span className="product-price">₹{p.price}</span>
                  <span className="product-unit"> / {p.unit}</span>
                </div>
                <button
                  disabled={p.stock === 0}
                  className="add-cart-btn"
                  onClick={() => add(p.id)}
                >
                  {p.stock === 0 ? "Sold out" : "+ Add"}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {!items.length && <p className="center">No products here yet.</p>}
    </>
  );
}
export function Farmers({ rows, chooseFarm }) {
  return rows.map((f) => (
    <div className="farmer-card" key={f._id}>
      <div className="farmer-avatar">{f.emoji}</div>
      <div className="farmer-name">{f.name}</div>
      <div className="farmer-location">📍 {f.loc}</div>
      {f.grower && (
        <>
          <p>{f.grower}</p>
          <a href="#products" onClick={() => chooseFarm(f._id)}>
            Shop this farm →
          </a>
        </>
      )}
      <div className="farmer-tags">
        {f.tags.map((t) => (
          <span className="farmer-tag" key={t}>
            {t}
          </span>
        ))}
      </div>
    </div>
  ));
}
export function Reviews({ rows }) {
  return [...rows, ...rows].map((t, i) => (
    <div className="testimonial-card" key={i}>
      <div className="t-stars">
        {"★".repeat(t.stars) + "☆".repeat(5 - t.stars)}
      </div>
      <p className="t-text">“{t.text}”</p>
      <div className="t-author">
        <div className="avatar">{t.name[0]}</div>
        <div>
          <div className="t-name">{t.name}</div>
          <div className="t-role">{t.role}</div>
        </div>
      </div>
    </div>
  ));
}
