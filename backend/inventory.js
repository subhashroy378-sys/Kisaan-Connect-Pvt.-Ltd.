import { Router } from "express";
export function inventoryRoutes({ Product, User, check, field }) {
  const router = Router();
  function details(body) {
    const { stock } = body;
    check(
      Number.isSafeInteger(stock) && stock >= 0 && stock <= 1000000,
      "Enter a whole stock quantity from 0 to 1,000,000",
    );
    const { name, price, unit, category, farmer, img } = body;
    check(
      Number.isSafeInteger(price) &&
        price > 0 &&
        price <= 100000 &&
        ["vegetables", "fruits", "dairy", "grains", "spices"].includes(
          category,
        ) &&
        /^https:\/\//.test(field(img, 1, 1000)),
    );
    return {
      stock,
      name: field(name),
      price,
      unit: field(unit),
      category,
      farmer: field(farmer),
      img: img.trim(),
    };
  }
  router.post("/", async (req, res) => {
    await Product.create({
      ...details(req.body),
      id: Date.now(),
      badge: "Fresh",
    });
    res.sendStatus(201);
  });
  // Reject stale forms if another admin edited the listing or a sale changed stock.
  function current(req) {
    return {
      _id: req.params.id,
      archived: { $ne: true },
      updatedAt: new Date(field(req.body.updatedAt)),
    };
  }
  router.post("/:id", async (req, res) => {
    const product = await Product.findOneAndUpdate(current(req), {
      $set: details(req.body),
    });
    check(product, "Listing changed. Refresh and try again.", 409);
    res.sendStatus(204);
  });
  router.post("/:id/delete", async (req, res) => {
    const product = await Product.findOneAndUpdate(current(req), {
      archived: true,
    });
    check(product, "Listing changed. Refresh and try again.", 409);
    await User.updateMany(
      {},
      { $pull: { cart: { sku: product.id }, wishlist: product.id } },
    );
    res.sendStatus(204);
  });
  return router;
}
