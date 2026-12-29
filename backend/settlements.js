import {randomUUID} from "node:crypto";
import mongoose from "mongoose";

const Policy = mongoose.model(
  "CommissionPolicy",
  new mongoose.Schema(
    {
      _id: String,
      bps: Number,
      changedBy: String,
    },
    { timestamps: true },
  ),
);

// Store basis points (1000 = 10%) and calculate amounts in integer paise.
export async function commissionRate() {
  return (await Policy.findById("marketplace").lean())?.bps ?? 1000;
}

// One row per farmer per order. No seller means a store-owned listing.
export function shares(order, onlySeller) {
  const groups = new Map();
  for (const item of order.items) {
    if (!item.seller || (onlySeller && item.seller !== onlySeller)) continue;
    const row = groups.get(item.seller) || {
      seller: item.seller,
      farm: item.farmer,
      gross: 0,
    };
    row.gross += item.qty * item.price * 100;
    groups.set(item.seller, row);
  }
  return [...groups.values()].map((row) => {
    const history = (order.ledger || [])
      .filter((e) => e.seller === row.seller)
      .map(({ kind, at, amount, reference }) => ({
        kind,
        at,
        amount,
        reference,
      }));
    const bps = order.commissionBps;
    const fee = bps == null ? 0 : Math.round((row.gross * bps) / 10000);
    const net = row.gross - fee;
    const state =
      order.status === "Cancelled"
        ? "Cancelled"
        : bps == null
          ? "Legacy"
          : order.status !== "Delivered"
            ? "Awaiting delivery"
            : history.at(-1)?.kind === "Refunded" &&
                history.some((e) => e.kind === "Settled")
              ? "Recovery due"
              : history.at(-1)?.kind || (net === 0 ? "No payout" : "Pending");
    return {
      ...row,
      order: order._id,
      date: order.createdAt,
      test: Boolean(order.payment),
      bps,
      fee,
      net,
      state,
      history,
    };
  });
}

export function installSettlements(app, Order, check, field) {
  app.post("/api/admin/commission", async (req, res) => {
    const { bps } = req.body;
    check(
      Number.isInteger(bps) && bps >= 0 && bps <= 10000,
      "Enter a rate from 0 to 100 percent",
    );
    await Policy.updateOne(
      { _id: "marketplace" },
      { bps, changedBy: req.user.id },
      { upsert: true },
    );
    res.sendStatus(204);
  });

  app.post("/api/admin/settlements", async (req, res) => {
    const { order, seller, kind } = req.body;
    check(
      [order, seller].every(
        (id) => typeof id === "string" && /^[a-f0-9]{24}$/.test(id),
      ),
    );

    const source = await Order.findById(order).select("+ledger").lean();
    const row = source && shares(source, seller)[0];
    check(row, "Unknown farmer share", 404);
    const allowed = {
      Pending: ["Settled", "Refunded"],
      Settled: ["Refunded"],
      "No payout": ["Refunded"],
      "Recovery due": ["Recovered"],
    };
    check(
      allowed[row.state]?.includes(kind),
      "This balance has changed or is ineligible",
      409,
    );
    check(req.body.test === row.test, "Check the payment type", 409);
    // Internal receipt IDs identify ledger entries, never proof of a bank transfer.
    const code = { Settled:"PAY", Refunded:"REF", Recovered:"REC" }[kind];
    const reference = req.body.reference == null || req.body.reference === ""
      ? (row.test ? "TEST-" : "KC-") + code + "-" + randomUUID()
      : field(req.body.reference, 3, 80);
    const amount = kind === "Refunded" ? row.gross : row.net;
    // Compare the history length inside the write, so simultaneous clicks
    // cannot record the same amount twice on standalone MongoDB.
    const result = await Order.updateOne(
      {
        _id: order,
        status: "Delivered",
        $expr: {
          $eq: [
            {
              $size: {
                $filter: {
                  input: { $ifNull: ["$ledger", []] },
                  as: "entry",
                  cond: { $eq: ["$$entry.seller", seller] },
                },
              },
            },
            row.history.length,
          ],
        },
      },
      {
        $push: {
          ledger: {
            seller,
            kind,
            reference,
            amount,
            at: new Date(),
            by: req.user.id,
          },
        },
      },
    );
    check(result.modifiedCount, "Balance changed. Refresh and try again.", 409);
    res.sendStatus(204);
  });
}
