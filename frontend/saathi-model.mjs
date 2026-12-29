// Train a small nearest-neighbour intent model in the browser. Only the
// examples below form the training set. Shopper text is never persisted.
const examples = {
  pending: [
    "pending payout",
    "pending",
    "pending balance",
    "pending payouts",
    "how much do I owe farmers",
    "unpaid amount",
    "settlement pending",
    "payout",
    "kitna dena hai",
    "बकाया",
  ],
  commission: [
    "commission",
    "platform earnings",
    "percentage rate",
    "my income",
    "kitna commission",
    "fees",
    "कमीशन",
  ],
  refund: [
    "refund",
    "refunds",
    "return customer money",
    "record refund",
    "customer refund process",
    "रिफंड",
  ],
  recovery: [
    "recovery due",
    "recovery",
    "recover from farmer",
    "record recovery",
    "get money back from farmer",
    "वसूली",
  ],
  reference: [
    "what reference do I enter",
    "transaction ID",
    "UTR",
    "automatic settlement",
    "record payout",
    "how to settle",
    "how to pay farmer",
    "settle money",
    "reference",
  ],
  summary: [
    "summary",
    "balance",
    "settlements",
    "overview",
    "settled amount",
    "total earnings",
    "report",
    "हिसाब",
  ],
  cheap: [
    "lowest price",
    "cheapest products",
    "budget",
    "affordable",
    "under",
    "below",
    "sasta",
    "सस्ता",
  ],
  stock: [
    "in stock",
    "available products",
    "show products",
    "what can I buy",
    "shop",
    "available",
  ],
  alert: [
    "out of stock",
    "notify me",
    "back in stock alert",
    "sold out",
    "restock",
    "stock alerts",
  ],
  orders: [
    "where is my order",
    "track order",
    "delivery status",
    "my orders",
    "order tracking",
  ],
  farm: ["shop by farm", "farmers", "farm", "growers", "किसान"],
  help: ["help", "hello", "hi", "namaste", "नमस्ते", "what can you do"],
};
const tokens = (s) => s.toLowerCase().match(/[\p{L}\p{M}]+/gu) || [];
const stop = new Set(
  "how much do is my are the to i what should we can you a me please it".split(
    " ",
  ),
);
const features = (text) => new Set(tokens(text).filter((w) => !stop.has(w)));
const samples = Object.entries(examples).flatMap(([intent, lines]) =>
  lines.map((line) => ({ intent, words: features(line) })),
);
const weights = new Map();
for (const { words } of samples)
  for (const word of words) weights.set(word, (weights.get(word) || 0) + 1);
for (const [word, n] of weights)
  weights.set(word, Math.log(1 + samples.length / n) ** 2);
const norm = (words) =>
  Math.sqrt([...words].reduce((v, w) => v + (weights.get(w) || 0), 0));
export function classify(text) {
  const words = features(text);
  let best = 0.42,
    label = "unknown";
  for (const s of samples) {
    const overlap = [...s.words].reduce(
      (v, w) => v + (words.has(w) ? weights.get(w) : 0),
      0,
    );
    const score = overlap / (norm(s.words) * norm(words));
    if (score > best) {
      best = score;
      label = s.intent;
    }
  }
  return label;
}

// Use an installed on-device language model for unfamiliar phrasing.
// No cloud requests, downloads, financial data or tool access.
export async function intent(text) {
  const local = classify(text);
  if (local !== "unknown" || !globalThis.LanguageModel) return local;
  let session;
  try {
    const model = globalThis.LanguageModel;
    if ((await model.availability()) !== "available") return local;
    session = await model.create();
    const labels = [...Object.keys(examples), "unknown"];
    const result = await session.prompt(
      "Classify this Kisaan Connect question. Return only one label: " +
        labels.join(", ") +
        ". Use unknown for unrelated questions. Question: " +
        JSON.stringify(text),
      { signal: AbortSignal.timeout(6000) },
    );
    const key = result.trim().toLowerCase();
    return labels.includes(key) ? key : local;
  } catch {
    return local;
  } finally {
    session?.destroy();
  }
}
const rupees = (n) =>
  (n / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" });
export function accounts(label, { stats, rate, rows, test }) {
  const due = stats["Pending payout"],
    recovery = stats["Recovery due"];
  const answers = {
    pending:
      rupees(due) +
      " pending. Farmer shares awaiting payout: " +
      rows.filter((r) => r.state === "Pending").length +
      ". Only delivered orders linked to a seller count.",
    commission:
      rupees(stats["Platform commission"]) +
      " in commission. The current rate is " +
      rate +
      "%. Older orders keep their checkout rate.",
    recovery:
      rupees(recovery) +
      " due back from farmers. After a paid order is refunded, record recovery only once the farmer returns their share.",
    refund:
      "Record refund reverses the entire farmer subtotal and commission. If already paid, the net share becomes recovery due. It does not return stock.",
    reference: test
      ? "Choose an action and confirm the simulation. A TEST reference is generated automatically."
      : "After payment, choose Record payout and confirm. Leave the reference blank for a Kisaan receipt or enter the UTR for reconciliation. A receipt is not proof of transfer.",
    summary: Object.entries(stats)
      .map(([k, v]) => k + " " + rupees(v))
      .join(" · "),
  };
  return (
    (test ? "Test only" : "Cash on delivery") +
    " · " +
    (answers[label] ||
      "Ask about pending payouts, commission, references, refunds or recovery.") +
    " I cannot move money or change records."
  );
}
export function findProducts(q, products) {
  const terms = tokens(q).map(
    (t) =>
      ({
        tomato: "tomatoes",
        potato: "potatoes",
        veggies: "vegetables",
        veggie: "vegetables",
        sabzi: "vegetables",
        doodh: "milk",
        tamatar: "tomatoes",
        haldi: "turmeric",
        फल: "fruits",
        दूध: "milk",
        सब्जी: "vegetables",
      })[t] || t,
  );
  const budget = q.match(
    /(under|below|up to|within|less than|upto|budget|₹)\s*(?:rs\.?|₹)?\s*(\d+)/i,
  );
  const matches = products.map((p) => {
    const words = tokens([p.name, p.category, p.farmer].join(" "));
    const score = terms.filter(
      (t) =>
        t.length > 2 &&
        t !== "fresh" &&
        words.some((w) => w === t || w + "s" === t || t + "s" === w),
    ).length;
    return { p, score };
  });
  const best = Math.max(0, ...matches.map((r) => r.score));
  if (!best && !budget) return null;
  return matches
    .filter(
      ({ p, score }) =>
        score === best &&
        (!budget ||
          (p.stock !== 0 &&
            (/under|below|less/i.test(budget[1])
              ? p.price < +budget[2]
              : p.price <= +budget[2]))),
    )
    .map((r) => r.p)
    .sort((a, b) => a.price - b.price);
}
