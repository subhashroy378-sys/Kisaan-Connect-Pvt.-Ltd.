import { Router } from "express";
import { inventoryRoutes } from "./inventory.js";

export async function publicFarms(User) {
  const users = await User.find({ "farm.status": "Approved" })
    .select("name farm.name farm.loc farm.crops")
    .lean();
  return users.map(({ _id, name, farm }) => ({
    _id,
    name: farm.name,
    grower: name,
    loc: farm.loc,
    tags: farm.crops,
    emoji: "🌱",
  }));
}

export function farmRoutes(deps) {
  const { User, Order, check, field } = deps;
  const router = Router();
  router.post("/apply", async (req, res) => {
    const { name, loc, address, crops } = req.body;
    const farm = {
      name: field(name),
      loc: field(loc),
      address: field(address, 3, 400),
      crops: field(crops)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      status: "Pending",
    };
    check(farm.crops.length, "Enter at least one crop");
    const applicant = await User.findOneAndUpdate(
      { _id: req.user.id, "farm.status": { $nin: ["Pending", "Approved"] } },
      { farm },
    );
    check(applicant, "Application already submitted", 409);
    res.sendStatus(201);
  });
  router.use((req, res, next) => {
    check(req.user.farm?.status === "Approved", "Farm approval required", 403);
    req.seller = req.user.id;
    next();
  });
  router.get("/", async (req, res) => {
    const orders = await Order.find({ "items.seller": req.seller })
      .select("createdAt items status")
      .sort("-createdAt")
      .lean();
    res.json({
      farm: req.user.farm,
      seller: req.seller,
      orders: orders.map((order) => {
        const items = order.items.filter((i) => i.seller === req.seller);
        return {
          ...order,
          items,
          total: items.reduce((s, i) => s + i.price * i.qty, 0),
        };
      }),
    });
  });
  router.use("/products", inventoryRoutes(deps));
  return router;
}
