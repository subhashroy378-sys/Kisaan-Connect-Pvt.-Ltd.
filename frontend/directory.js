// Catalogue-only suppliers have no account ID. Keep these keys out of order data.
const byName = name => "catalog:" + name.trim().replace(/\s+/g, " ").toLowerCase();
export function storefront(data) {
  const farmers = data.farmers.map(f => ({...f}));
  const names = new Map(farmers.filter(f => !f.grower).map(f => [byName(f.name), f]));
  const products = data.products.map(p => {
    let farmKey = p.seller;
    if (!farmKey && p.farmer?.trim()) {
      const key = byName(p.farmer);
      if (!names.has(key)) {
        const entry = {_id:key, name:p.farmer.trim(), catalogOnly:true, tags:[]};
        names.set(key, entry);
        farmers.push(entry);
      }
      const row = names.get(key);
      row.listed = true;
      if (row.catalogOnly && !row.tags.includes(p.name)) row.tags.push(p.name);
      farmKey = row._id;
    }
    const fresh = ["vegetables", "fruits", "dairy"].includes(p.category);
    const badge = p.badge?.trim();
    const label = fresh && !/\bfresh\b/i.test(badge || "")
      ? ["Fresh", badge].filter(Boolean).join(" · ") : badge;
    return {...p, farmKey, label};
  });
  return {...data, farmers, products};
}
