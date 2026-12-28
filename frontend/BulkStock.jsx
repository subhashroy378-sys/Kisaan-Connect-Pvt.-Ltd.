import React, { useState } from "react";

export default function BulkStock({ products, action, busy }) {
  const [rows, setRows] = useState(null);
  const [units, setUnits] = useState("100");
  const restored = products.filter(p => !p.seller && p.id >= 9000000000002 && p.id <= 9000000000016);
  if (!restored.length) return null;
  if (!rows) return (
    <button disabled={busy} onClick={() => {
      setUnits("100");
      setRows(restored.map(p => ({...p, selected: p.stock === 0})));
    }}>Bulk Update Stock</button>
  );
  const selected = rows.filter(p => p.selected);
  function save(e) {
    e.preventDefault();
    if (!selected.length || busy) return;
    if (!window.confirm("Set stock to " + units + " units each for " + selected.length +
      " selected products? This replaces current quantities on the public store. Prices stay unchanged.")) return;
    action("bulk-stock", { rows: selected.map(({id, updatedAt}) =>
      ({id, updatedAt, stock: Number(units)})) }, () => setRows(null));
  }
  return (
    <form className="kc-bulk" onSubmit={save}>
      <h3>Bulk Update Stock</h3>
      <p>Only restored products appear here. Sold-out items are selected by default. Prices stay unchanged.</p>
      <label>New stock per selected product
        <input type="number" min="0" max="1000000" required value={units}
          onChange={e => setUnits(e.target.value)} />
      </label>
      <div className="kc-tools">
        <button type="button" onClick={() => setRows(rows.map(p => ({...p, selected: true})))}>Select all</button>
        <button type="button" onClick={() => setRows(rows.map(p => ({...p, selected: false})))}>Clear selection</button>
      </div>
      {rows.map(p => (
        <label className="kc-stock-line" key={p.id}>
          <input type="checkbox" checked={p.selected}
            onChange={() => setRows(rows.map(r => r.id === p.id ? {...r, selected: !r.selected} : r))} />
          <span>{p.name}<small>₹{p.price} / {p.unit}</small></span>
          <strong>{p.stock}{p.selected && units && " → " + units}</strong>
        </label>
      ))}
      <div className="kc-tools">
        <button className="kc-primary" disabled={busy || !selected.length}>Update stock ({selected.length})</button>
        <button type="button" disabled={busy} onClick={() => setRows(null)}>Cancel</button>
      </div>
    </form>
  );
}
