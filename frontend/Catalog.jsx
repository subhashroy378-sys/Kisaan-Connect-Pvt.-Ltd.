import { ArrowRight, Heart, Tractor } from "lucide-react";
import { harvest } from "./harvest";
import { Score } from "./Customer";
import React, { useState } from "react";
export const categories = ["vegetables", "fruits", "dairy", "grains", "spices"];
export function Search({ add, data }) {
  const [q, set] = useState("");
  const matches = data.products
    .filter((p) =>
      [p.name, p.category, p.farmer].some((v) =>
        String(v ?? "").toLowerCase().includes(q.trim().toLowerCase()),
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
  const [query, search] = useState("");
  const [sort, sortBy] = useState("");
  const [inStock, onlyAvailable] = useState(false);
  const terms = query.trim().toLowerCase().split(/\s+/);
  const items = data.products.filter((p) => {
    const text = [p.name, p.category, p.farmer].join(" ").toLowerCase();
    return terms.every(term => text.includes(term)) &&
      (!inStock || p.stock !== 0) &&
      (!farm || p.farmKey === farm) &&
      (category === "saved" ? wishlist.includes(p.id)
        : category === "all" || p.category === category);
  });
  if (sort === "name") items.sort((a,b) => a.name.localeCompare(b.name, "en-IN"));
  if (sort === "asc" || sort === "desc")
    items.sort((a,b) => (a.price - b.price) * (sort === "asc" ? 1 : -1));

  function reset() {
    search(""); sortBy(""); onlyAvailable(false); set("all"); chooseFarm("");
  }
  return (
    <>
      <div className="market-banners">
        {[["vegetables", "Salad essentials"], ["fruits", "Fresh fruit picks"]].map(([key, title]) => (
          <button key={key} className={"market-banner " + key} onClick={() => {
            reset();
            set(key);
            document.getElementById("market-categories").scrollIntoView({block:"start"});
          }}>
            <strong>{title}</strong>
            <span>Shop now <ArrowRight size={16} /></span>
          </button>
        ))}
      </div>
      <div id="market-categories" className="filter-tabs" role="group" aria-label="Shop by category">
        {["all", ...categories].map(c => (
          <button key={c} aria-pressed={category === c} onClick={() => set(c)}>
            <img className="category-photo" src={harvest[c]} alt="" width="480" height="400" />
            {c === "all" ? "Shop all" : c[0].toUpperCase() + c.slice(1)}
          </button>
        ))}
      </div>
      <div className="market-tools">
        <input type="search" aria-label="Search all listings" placeholder="Search products or farms"
          value={query} onChange={e => search(e.target.value)} />
        <select aria-label="Sort products" value={sort} onChange={e => sortBy(e.target.value)}>
          <option value="">Featured</option>
          <option value="asc">Price · Low to high</option>
          <option value="desc">Price · High to low</option>
          <option value="name">Name · A to Z</option>
        </select>
      {data.farmers.some((f) => f.grower || f.listed) && (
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
              .filter((f) => f.grower || f.listed)
              .map((f) => (
                <option value={f._id} key={f._id}>
                  {f.name}{f.loc && " · " + f.loc}
                </option>
              ))}
          </select>
        </div>
      )}
        <label><input type="checkbox" checked={inStock}
          onChange={e => onlyAvailable(e.target.checked)} /> In stock only</label>
      </div>
      <div className="market-count">
        <button className="market-saved" aria-pressed={category === "saved"}
          onClick={() => set(category === "saved" ? "all" : "saved")}>
          <Heart size={16} fill={category === "saved" ? "currentColor" : "none"} /> Saved
        </button>
        <span role="status">{items.length} {items.length === 1 ? "product" : "products"}</span>
        {(query || sort || inStock || farm || category !== "all") &&
          <button onClick={reset}>Clear filters</button>}
      </div>
      <div className="products-grid">
        {items.map((p) => (
          <article className="product-card" key={p.id}>
            <div className="product-img-wrap">
              <img key={p.img} src={p.img} alt={p.name} loading="lazy" role="button"
                onError={e => {
                  const photo = e.currentTarget;
                  if (photo.dataset.fallback) return;
                  photo.dataset.fallback = "true";
                  photo.alt = p.name + " (category photo)";
                  photo.src = harvest[p.category] || harvest.all;
                }} tabIndex={0}
                onClick={()=>view(p.id)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();view(p.id);}}}/>
              <span className="category-caption">Category photo</span>
              {p.label && <span className="product-badge-tag">{p.label}</span>}
              <button
                className="product-wishlist"
                aria-label={"Save " + p.name}
                aria-pressed={wishlist.includes(p.id)}
                onClick={() => wish(p.id)}
              >
                <Heart size={18} aria-hidden="true" fill={wishlist.includes(p.id) ? "currentColor" : "none"} />
              </button>
            </div>
            <div className="product-info">
              <div className="product-category">{p.category}</div>
              <button className="product-name buyer-link" onClick={()=>view(p.id)}>{p.name}</button>
              <Score ratings={data.ratings} sku={p.id}/>
              <div className="product-farmer"><Tractor size={15} aria-hidden="true" /> {p.farmer}</div>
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
      {!items.length && <p className="center">No matching products. Try another category or clear your filters.</p>}
    </>
  );
}
export function Farmers({ rows, chooseFarm }) {
  return rows.map((f) => (
    <div className="farmer-card" key={f._id}>
      <div className="farmer-avatar">{f.emoji || <Tractor aria-hidden="true" size={32} />}</div>
      <div className="farmer-name">{f.name}</div>
      {f.loc && <div className="farmer-location">📍 {f.loc}</div>}
      {(f.grower || f.listed) && (
        <>
          {f.grower && <p>{f.grower}</p>}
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
