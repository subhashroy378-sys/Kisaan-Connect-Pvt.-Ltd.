import {movement} from "./restock.js";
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

export async function updateRestoredProducts(Product, rows, check) {
  check(Array.isArray(rows) && rows.length > 0 && rows.length <= listings.length);
  const seen = new Set();
  const operations = rows.map(row => {
    check(row && listings.some(p => p.id === row.id) && !seen.has(row.id));
    seen.add(row.id);
    const { id, stock, updatedAt } = row;
    check(Number.isInteger(stock) && stock >= 0 && stock <= 1000000);
    check(typeof updatedAt === "string" && Number.isFinite(Date.parse(updatedAt)));
    return { updateOne: {
      filter: { id, seller: null, archived: { $ne: true }, updatedAt: new Date(updatedAt) },
      update: { $set: { stock, ...(stock?{restockDate:""}:{}) }, ...movement("Bulk set to",stock) },
    } };
  });
  const result = await Product.bulkWrite(operations);
  return { updated: result.matchedCount, skipped: rows.length - result.matchedCount };
}
