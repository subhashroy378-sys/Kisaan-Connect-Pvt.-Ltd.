import {shares, commissionRate} from "./settlements.js";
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
    const farm = { ...farmDetails(req.body, field, check), status: "Pending" };
    const applicant = await User.findOneAndUpdate(
      { _id: req.user.id, "farm.status": { $nin: ["Pending", "Approved", "Suspended"] } },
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
      .select("createdAt items status payment.method commissionBps ledger")
      .sort("-createdAt")
      .lean();
    res.json({
      inventory:await deps.inventorySummary(deps.Product,{seller:req.seller}),
      farm: req.user.farm,
      seller: req.seller,
      commissionBps:await commissionRate(),
      shares:orders.flatMap(order=>shares(order,req.seller)),
      orders: orders.map(({ledger,...order}) => {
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


function farmDetails(body, field, check) {
    const { name, loc, address, crops } = body;
    const farm = {
      name: field(name),
      loc: field(loc),
      address: field(address, 3, 400),
      crops: field(crops)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),

    };
    check(farm.crops.length, "Enter at least one crop");
    return farm;
}

// Only products belonging to approved farms or to the store are for sale.
export async function availableProducts(User) {
  const approved = await User.distinct("_id", { "farm.status": "Approved" });
  return { archived: { $ne: true }, seller: { $in: [null, ...approved.map(String)] } };
}

export function manageFarms({User, Product, field, check}) {
  const router = Router();
  router.post("/:id/edit", async (req, res) => {
    const info = farmDetails(req.body, field, check);
    const updated = await User.findOneAndUpdate(
      { _id: req.params.id, "farm.status": field(req.body.current) },
      { $set: { "farm.name": info.name, "farm.loc": info.loc,
                "farm.address": info.address, "farm.crops": info.crops } },
      { returnDocument: "after" },
    );
    check(updated, "Refresh the application before editing", 409);
    await Product.updateMany({ seller: updated.id }, { farmer: info.name });
    res.sendStatus(204);
  });

  router.post("/:id", async (req, res) => {
    const next = field(req.body.status);
    const transitions = {
      Approved: ["Pending", "Suspended"],
      Rejected: ["Pending"],
      Suspended: ["Approved"],
      Removed: ["Approved", "Suspended"],
    };
    check(Object.hasOwn(transitions, next), "Unknown action");
    const from = req.body.current ? [field(req.body.current)] : ["Pending"];
    check(transitions[next].includes(from[0]), "Invalid status change", 409);
    const previous = await User.findOneAndUpdate(
      { _id: req.params.id, "farm.status": from[0] },
      next === "Removed" ? { $unset: { farm: 1 } } : { $set: { "farm.status": next } },
    );
    check(previous, "Farm status changed. Refresh and retry.", 409);
    if (next === "Removed" || next === "Suspended") {
      const owned = { seller: previous.id, archived: { $ne: true } };
      const ids = await Product.distinct("id", owned);
      if (next === "Removed") await Product.updateMany(owned, { archived: true });
      if (ids.length) await User.updateMany({}, {
        $pull: { cart: { sku: { $in: ids } }, wishlist: { $in: ids } },
      });
    }
    res.sendStatus(204);
  });
  return router;
}
