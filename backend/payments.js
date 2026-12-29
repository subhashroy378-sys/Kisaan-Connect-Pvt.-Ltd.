import { createHmac, timingSafeEqual } from "node:crypto";

export function testPayments({
  app,
  model,
  Order,
  User,
  place,
  check,
  field,
  limited,
}) {
  const key = process.env.RAZORPAY_KEY_ID || "";
  const secret = process.env.RAZORPAY_KEY_SECRET;
  const sandbox = process.env.NODE_ENV === "production";
  const enabled =
    /^rzp_test_[a-zA-Z0-9]+$/.test(key) &&
    Boolean(secret);
  const allowed = user => enabled && Boolean(user?.id);
  const Attempt = model("PaymentAttempt", {
    buyer: String,
    sandbox: Boolean,
    draft: Object,
    cartIds: [String],
    gateway: { type: String, unique: true },
    state: String,
    paymentId: String,
    method: String,
  });

  async function request(path, body) {
    let response;
    try {
      response = await fetch("https://api.razorpay.com/v1/" + path, {
        method: body ? "POST" : "GET",
        headers: {
          Authorization:
            "Basic " + Buffer.from(key + ":" + secret).toString("base64"),
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(12000),
      });
    } catch {
      check(
        false,
        "Razorpay unavailable. Check payment history before retrying.",
        424,
      );
    }
    check(
      response.ok,
      "Razorpay request failed. Check your test keys and payment history.",
      424,
    );
    return response.json();
  }

  async function begin(draft, user) {
    check(allowed(user), "Razorpay test mode is unavailable", 400);
    const amount = draft.total * 100;
    check(
      Number.isSafeInteger(amount) && amount >= 100,
      "Invalid payment amount",
    );
    const order = await request("orders", {
      amount,
      currency: "INR",
      receipt: draft.key,
    });
    check(
      /^order_[a-zA-Z0-9]+$/.test(order.id) &&
        order.amount === amount &&
        order.currency === "INR",
      "Unexpected Razorpay order",
      424,
    );
    await Attempt.create({
      buyer: draft.buyer,
      cartIds: sandbox ? user.cart.map(line => String(line._id)) : [],
      draft: sandbox ? { total: draft.total, key: draft.key } : draft,
      sandbox,
      gateway: order.id,
      state: "Pending",
    });
    return { key, order_id: order.id, amount, currency: "INR" };
  }

  // If the browser closed before the callback, query the stored order directly.
  // Only a payment confirmed by Razorpay can create a store order.
  app.post("/api/payments/check", limited, async (req, res) => {
    check(allowed(req.user), "Test payments disabled", 403);
    const gateway = field(req.body.gateway);
    const attempt = await Attempt.findOne({ buyer: req.user.id, gateway });
    check(attempt && Boolean(attempt.sandbox) === sandbox, "Payment not found", 404);
    const { draft } = attempt;
    if (sandbox && attempt.state === "Captured") return res.json({ state: "Captured" });
    const prior = !sandbox && await Order.findOne({ key: draft.key, buyer: req.user.id });
    if (prior) {
      if (attempt.state !== "Captured")
        await Attempt.updateOne({ _id: attempt.id }, { state: "Captured" });
      return res.json({ state: "Captured", order: prior });
    }
    const callback = req.body.callback;
    if (callback !== undefined) {
      const id = field(callback?.razorpay_payment_id);
      const signature = field(callback.razorpay_signature);
      const expected = createHmac("sha256", secret)
        .update(attempt.gateway + "|" + id)
        .digest();
      check(
        callback.razorpay_order_id === attempt.gateway &&
          /^pay_[a-zA-Z0-9]+$/.test(id) &&
          /^[a-f0-9]{64}$/i.test(signature) &&
          timingSafeEqual(expected, Buffer.from(signature, "hex")),
        "Payment signature did not match",
        400,
      );
    }
    const result = await request("orders/" + attempt.gateway + "/payments");
    const rows = result.items.filter(
      (p) =>
        p.order_id === attempt.gateway &&
        (!callback || p.id === callback.razorpay_payment_id),
    );
    const paid = rows.find(
      (p) => p.status === "captured" && p.captured === true,
    );
    if (!paid) {
      const state =
        rows.length && rows.every((p) => p.status === "failed")
          ? "Failed"
          : "Pending";
      await Attempt.updateOne(
        { _id: attempt.id, state: { $in: ["Pending", "Failed"] } },
        { state },
      );
      return res.json({ state });
    }
    check(
      paid.amount === draft.total * 100 &&
        paid.currency === "INR" &&
        /^pay_[a-zA-Z0-9]+$/.test(paid.id),
      "Test payment needs review",
      424,
    );
    const payment = { paymentId: paid.id, method: paid.method, gateway };
    // Deployed tests are receipts only. Never call place or mutate inventory.
    if (sandbox) {
      // Basket saves replace the lines with fresh IDs, even for identical items.
      // A delayed verification or retry must never clear a newer basket.
      const ids = attempt.cartIds;
      if (ids?.length && ids.every(id => /^[a-f0-9]{24}$/i.test(id))) {
        const match = { _id: req.user.id, cart: { $size: ids.length } };
        ids.forEach((id, index) => { match[`cart.${index}._id`] = id; });
        await User.updateOne(match, { $set: { cart: [] } });
      }
      await Attempt.updateOne({ _id: attempt.id }, { state: "Captured", ...payment });
      return res.json({ state: "Captured" });
    }
    // A short lease guards concurrent callbacks. The unique store key also
    // prevents a duplicate order if a process exits during confirmation.
    const locked = await Attempt.findOneAndUpdate(
      {
        _id: attempt.id,
        $or: [
          { state: { $in: ["Pending", "Failed"] } },
          {
            state: "Processing",
            updatedAt: { $lt: new Date(Date.now() - 120000) },
          },
        ],
      },
      { state: "Processing", ...payment },
    );
    if (!locked)
      return res.json({ state: (await Attempt.findById(attempt.id)).state });
    let order;
    try {
      order = await place({ ...draft, payment });
    } catch (error) {
      await Attempt.updateOne(
        { _id: attempt.id },
        { state: error.status === 409 ? "Needs review" : "Pending" },
      );
      if (error.status === 409) return res.json({ state: "Needs review" });
      throw error;
    }
    await Attempt.updateOne({ _id: attempt.id }, { state: "Captured" });
    res.json({ state: "Captured", order });
  });

  async function history(buyer) {
    return Attempt.find({ buyer })
      .sort("-createdAt")
      .select("gateway state createdAt draft.total paymentId method sandbox")
      .lean();
  }
  return { enabled, sandbox, begin, history };
}
