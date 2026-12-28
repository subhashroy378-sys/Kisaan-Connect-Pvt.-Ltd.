import sample from "./sample.js";

// Original GitHub Pages listings 2–16. Stable IDs protect renamed and archived items.
const listings = sample.products.filter(p => p.id >= 2 && p.id <= 16)
  .map(({ id, name, category, price, unit, img, farmer }) => ({
    id: 9000000000000 + id, name, category, price, unit, img, farmer,
  }));

const normalize = name => (name || "").trim().toLowerCase().replace(/\s+/g, " ");

export async function restorePreviousProducts(Product) {
  const existing = await Product.find().select("id name").lean();
  const names = new Set(existing.map(p => normalize(p.name)));
  const ids = new Set(existing.map(p => p.id));
  let added = 0;
  for (const item of listings) {
    if (ids.has(item.id) || names.has(normalize(item.name))) continue;
    try {
      await Product.create({ ...item, stock: 0 });
      added++;
    } catch (error) {
      // A simultaneous restore may have inserted this unique SKU first.
      if (error.code !== 11000 || !error.keyPattern?.id) throw error;
    }
  }
  return { added, skipped: listings.length - added };
}
