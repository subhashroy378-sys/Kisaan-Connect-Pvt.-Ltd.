import mongoose from "mongoose";
import { availableProducts } from "./farms.js";

export function movement(reason, quantity) {
  return {
    $push: {
      movements: { $each: [{ reason, quantity, at: new Date() }], $slice: -20 },
    },
  };
}
export function schedule(body, stock, check) {
  if (stock || !body.restockDate) return "";
  const date = body.restockDate;
  check(
    typeof date === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().startsWith(date) &&
      Date.parse(date + "T23:59:59+05:30") >= Date.now(),
    "Choose today or a future restock date",
  );
  return date;
}

const schema = new mongoose.Schema(
  {
    buyer: String,
    sku: Number,
    email: Boolean,
    ready: Boolean,
    sent: Boolean,
    retry: Date,
    attempts: { type: Number, default: 0 },
  },
  { timestamps: true },
);
schema.index({ buyer: 1, sku: 1 }, { unique: true });
schema.index({ ready: 1, sku: 1 });
const Alert = mongoose.model("Restock", schema);

export async function inventorySummary(Product, filter) {
  const products = await Product.find({ ...filter, archived: { $ne: true } })
    .select("id +movements")
    .lean();
  const counts = await Alert.aggregate([
    { $match: { ready: false, sku: { $in: products.map((p) => p.id) } } },
    { $group: { _id: "$sku", count: { $sum: 1 } } },
  ]);
  const totals = new Map(counts.map((c) => [c._id, c.count]));
  return Object.fromEntries(
    products.map((p) => [
      p.id,
      { waiting: totals.get(p.id) || 0, history: p.movements || [] },
    ]),
  );
}

export async function sendRestock(
  alert,
  product,
  email,
  env = process.env,
  send = fetch,
) {
  if (!email || !env.RESEND_API_KEY || !env.MAIL_FROM) return false;
  const result = await send("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(6000),
    headers: {
      Authorization: "Bearer " + env.RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": "restock-" + alert._id,
    },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to: [email],
      subject: "Back in stock at Kisaan Connect",
      text:
        product.name +
        " is available again. Stock may change.\nhttps://kisaan-connect-api.onrender.com/#products",
    }),
  });
  return result.ok;
}

export async function installRestock(app, User, Product, check, limited) {
  await Alert.init();
  const list = (buyer) =>
    Alert.find({ buyer }).select("sku ready email -_id").lean();
  app.post("/api/restock", limited, async (req, res) => {
    const { sku, subscribe } = req.body;
    check(
      Number.isSafeInteger(sku) && typeof subscribe === "boolean",
      "Invalid alert",
    );
    const key = { sku, buyer: req.user.id };
    if (subscribe) {
      check(
        await Product.exists({
          id: sku,
          stock: 0,
          ...(await availableProducts(User)),
        }),
        "Stock changed. Refresh the catalogue.",
        409,
      );
      const email = Boolean(
        req.user.emailVerified &&
        process.env.RESEND_API_KEY &&
        process.env.MAIL_FROM,
      );
      await Alert.deleteOne({ ...key, ready: true });
      await Alert.updateOne(
        key,
        { $setOnInsert: { ...key, ready: false, email, sent: false } },
        { upsert: true },
      );
    } else await Alert.deleteOne(key);
    res.json(await list(key.buyer));
  });
  // Persist subscriptions across restarts. A single worker handles bulk edits,
  // seller updates and cancelled orders without delaying checkout.
  let running = false;
  async function processAlerts() {
    if (running) return;
    running = true;
    try {
      const due = {
        email: true,
        sent: false,
        attempts: { $lt: 5 },
        $or: [{ retry: null }, { retry: { $lte: new Date() } }],
      };
      const ids = await Alert.distinct("sku", { $or: [{ ready: false }, due] });
      if (!ids.length) return;
      const products = await Product.find({
        id: { $in: ids },
        stock: { $gt: 0 },
        ...(await availableProducts(User)),
      })
        .select("id name")
        .lean();
      const available = products.map((p) => p.id);
      await Alert.updateMany(
        { sku: { $in: available }, ready: false },
        { $set: { ready: true } },
      );
      for (let i = 0; i < 15; i++) {
        const a = await Alert.findOneAndUpdate(
          { ...due, ready: true, sku: { $in: available } },
          {
            $set: { retry: new Date(Date.now() + 300000) },
            $inc: { attempts: 1 },
          },
        );
        if (!a) break;
        const recipient = await User.findOne({
          _id: a.buyer,
          emailVerified: true,
        }).select("email");
        const p = products.find((p) => p.id === a.sku);
        if (
          recipient &&
          (await Product.exists({
            id: p.id,
            stock: { $gt: 0 },
            archived: { $ne: true },
          })) &&
          (await sendRestock(a, p, recipient.email).catch(() => false))
        )
          await Alert.updateOne({ _id: a._id }, { $set: { sent: true } });
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
    } catch {
      console.warn("Restock check failed. Will retry.");
    } finally {
      running = false;
    }
  }
  setInterval(
    processAlerts,
    process.env.NODE_ENV === "test" ? 200 : 15000,
  ).unref();
  return list;
}
