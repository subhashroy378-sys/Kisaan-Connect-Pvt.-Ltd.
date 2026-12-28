// Loaded only by the integration test process. No gateway traffic.
if (process.env.NODE_ENV !== "test") throw Error("Test fixture only");
const original = globalThis.fetch;
const amounts = new Map();
globalThis.fetch = async (url, options) => {
  if (!String(url).startsWith("https://api.razorpay.com/"))
    return original(url, options);
  if (options.method === "POST") {
    const id = "order_Test" + (amounts.size + 1);
    const { amount, currency } = JSON.parse(options.body);
    amounts.set(id, amount);
    return Response.json({ id, amount, currency });
  }
  const id = url.split("/").at(-2);
  const status = id.endsWith("1") ? "failed" : "captured";
  return Response.json({
    items: [
      {
        order_id: id,
        id: "pay_Test",
        method: "upi",
        currency: "INR",
        amount: amounts.get(id) + (id.endsWith("2") ? 1 : 0),
        status,
        captured: status === "captured",
      },
    ],
  });
};
