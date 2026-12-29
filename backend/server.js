import { installRestock, inventorySummary, movement } from "./restock.js";
import { enquiryAlert } from "./enquiry-alert.js";
import { restorePreviousProducts, updateRestoredProducts } from "./previousCatalog.js";
import {commissionRate, shares, installSettlements} from "./settlements.js";
import { testPayments } from "./payments.js";
import { farmRoutes, publicFarms, availableProducts, manageFarms } from "./farms.js";
import { inventoryRoutes } from "./inventory.js";
import "dotenv/config";
import express from "express";
import session from "express-session";
import MongoStore from "connect-mongo";
import mongoose from "mongoose";
import { installAuth } from "./auth.js";
import { rateLimit } from "express-rate-limit";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import sample from "./sample.js";

const production = process.env.NODE_ENV === "production";
let uri = process.env.MONGODB_URI;
let local;
if (production && (!uri || !process.env.SESSION_SECRET))
  throw Error("Set MONGODB_URI and SESSION_SECRET");
if (!uri) {
  const { MongoMemoryServer } = await import("mongodb-memory-server-core");
  fs.mkdirSync(".data", { recursive: true });
  local = await MongoMemoryServer.create({
    binary: { version: "8.0.12" },
    instance: { dbPath: process.cwd() + "/.data", storageEngine: "wiredTiger" },
  });
  uri = local.getUri("kisaan");
}
await mongoose.connect(uri);
const model = (name, fields) =>
  mongoose.model(name, new mongoose.Schema(fields, { timestamps: true }));
const User = model("User", {
  email: { type: String, unique: true },
  name: String,
  password: String,
  authVersion: Number,
  hasPassword: { type:Boolean, default:true },
  emailVerified: Boolean,
  googleUid: {type:String,unique:true,sparse:true},
  verifiedPhone:String,
  resetHash:{type:String,select:false},resetUntil:{type:Date,select:false},
  verifyHash:{type:String,select:false},verifyUntil:{type:Date,select:false},
  admin: Boolean,
  phone:String, addresses:[{label:String,address:String,phone:String}],
  farm: {
    name: String,
    loc: String,
    address: String,
    crops: [String],
    status: String,
  },
  cart: [{ sku: Number, qty: Number }],
  wishlist: [Number],
});
const Product = model("Product", {
  id: { type: Number, unique: true },
  name: String,
  price: Number,
  unit: String,
  category: String,
  farmer: String,
  description:String,
  img: String,
  badge: String,
  seller: String,
  photo: { type: Buffer, select: false },
  stock: Number, restockDate:String,
  movements:{type:[{at:Date,reason:String,quantity:Number}],select:false,default:undefined},
  archived: Boolean,
});
const Farmer = model("Farmer", {
  name: String,
  loc: String,
  emoji: String,
  tags: [String],
});
const Review = model("Review", {
  name: String,
  text: String,
  stars: Number,
  role: String,
});
const Rating = model("Rating", {
  sku:Number, stars:Number, name:String, text:String, buyer:String,
  purchaseKey:{type:String,unique:true},
});
const Order = model("Order", {
  buyer: String,
  pin: {type: new mongoose.Schema({lat:Number,lng:Number},{_id:false}),default:undefined},
  payment: Object,
  commissionBps: Number,
  ledger: {type:Array,select:false,default:undefined},
  customer:String, events:[{status:String,at:Date}],
  items: Array,
  total: Number,
  address: String,
  phone: String,
  status: String,
  key: { type: String, unique: true },
});
const Inquiry = model("Inquiry", {
  alertStatus: String,
  name: String,
  email: String,
  phone: String,
  subject: String,
  message: String,
  resolved: Boolean,
});
await Promise.all([User, Product, Order, Rating].map((m) => m.init()));
const Demo = model("Demo", { seeded: Boolean });
if (!production && process.env.SEED_DEMO === "true") {
  await Demo.updateOne({}, { seeded: true }, { upsert: true });
  for (const [m, rows] of [
    [Product, sample.products],
    [Farmer, sample.farmers],
    [Review, sample.reviews],
  ])
    if (!(await m.exists({}))) await m.insertMany(rows);
}
const demo = Boolean(await Demo.exists({ seeded: true }));
if (production && demo)
  throw Error("Use a separate database without demo data");
if (process.env.PROMOTE_USER_ID) {
  const result = await User.updateOne(
    { _id: process.env.PROMOTE_USER_ID },
    { admin: true },
  );
  if (!result.matchedCount) throw Error("Unknown account ID");
}
const app = express();
if (production) {
  app.set("trust proxy", 1);
  const dist = fileURLToPath(new URL("../frontend/dist/", import.meta.url));
  app.use(express.static(dist, {
    setHeaders(res, path) {
      if (path.endsWith(".html")) res.set("Cache-Control", "no-cache");
    },
  }));
}
const smallBody = express.json({ limit: "32kb" });
app.use((req, res, next) =>
  /^\/api\/(admin|farmer)\/products(\/|$)/.test(req.path)
    ? next()
    : smallBody(req, res, next),
);
app.use((req, res, next) => {
  if (
    req.method === "POST" &&
    (!req.is("application/json") ||
      req.headers["sec-fetch-site"] === "cross-site")
  )
    return res.sendStatus(403);
  res.set("Cache-Control", "no-store");
  next();
});
// A stable per-installation key keeps local logins valid across restarts.
function sessionKey(){
  if(process.env.SESSION_SECRET)return process.env.SESSION_SECRET;
  fs.mkdirSync(".data",{recursive:true});
  const path=".data/session-key";
  if(!fs.existsSync(path)){
    fs.writeFileSync(path,randomBytes(32).toString("hex"),{flag:"wx",mode:0o600});
  }
  return fs.readFileSync(path,"utf8").trim();
}
app.use(
  session({
    secret: sessionKey(),
    store: MongoStore.create({ client: mongoose.connection.getClient() }),
    saveUninitialized: false,
    resave: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: production,
      maxAge: 604800000,
    },
  }),
);
const limited = rateLimit({ windowMs: 60000, limit: 20 });
function check(ok, message = "Invalid request", status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
function field(value, min = 1, max = 120) {
  check(
    typeof value === "string" &&
      value.trim().length >= min &&
      value.length <= max,
    "Check the form fields",
  );
  return value.trim();
}
function emailOf(value) {
  const email = field(value).toLowerCase();
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Enter a valid email");
  return email;
}
app.get("/api/catalog", async (req, res) =>
  res.json({
    products: await Product.find(await availableProducts(User)).lean(),
    farmers: [...(await publicFarms(User)), ...(await Farmer.find())],
    reviews: await Review.find(),
    ratings: await Rating.find().select("sku name stars text createdAt").sort("-createdAt"),
    delivered: await Order.countDocuments({ status: "Delivered", payment:{$exists:false} }),
    razorpay: payments.enabled && !payments.sandbox,
    paymentSimulation: payments.enabled && payments.sandbox,
    demo,
  }),
);
await installAuth({app,User,check,field,emailOf});
app.post("/api/logout", (req, res) =>
  req.session.destroy((err) => res.sendStatus(err ? 500 : 204)),
);
app.post("/api/contact", limited, async (req, res) => {
  const { cName, cEmail, cPhone, cSubject, cMsg } = req.body;
  const enquiry = await Inquiry.create({
    alertStatus: "Email alert pending",
    name: field(cName),
    email: emailOf(cEmail),
    phone: field(cPhone || "", 0),
    subject: field(cSubject || "", 0),
    message: field(cMsg, 1, 3000),
  });
  res.sendStatus(201);
  const alertStatus = await enquiryAlert(User, enquiry.id);
  await Inquiry.updateOne({_id: enquiry._id}, {$set: {alertStatus}})
    .catch(() => console.warn("Could not record enquiry alert status"));
});
app.get("/api/photos/:id", async (req, res) => {
  check(mongoose.isObjectIdOrHexString(req.params.id), "Image not found", 404);
  const product = await Product.findOne({
    _id: req.params.id,
    ...await availableProducts(User),
  }).select("+photo");
  check(product?.photo, "Image not found", 404);
  res.type("image/webp").send(product.photo);
});
app.use("/api", async (req, res, next) => {
  req.user =
    req.session.uid &&
    (await User.findById(req.session.uid).select("-password"));
  if(req.user && (req.user.authVersion||0)!==(req.session.version||0)) req.user=null;
  if (!req.user && req.path === "/me") return res.json(null);
  check(req.user, "Please sign in", 401);
  next();
});
const restocks = await installRestock(app,User,Product,check,rateLimit({windowMs:60000,limit:30,keyGenerator:req=>req.user.id}));
const payments = testPayments({app,model,Order,User,place,check,field,limited});
app.get("/api/me", async (req, res) =>
  res.json({
    ...req.user.toObject(),
    restocks:await restocks(req.user.id),
    googleLinked:Boolean(req.user.googleUid), googleUid:undefined, authVersion:undefined,
    payments: await payments.history(req.user.id),
    reviewed: await Rating.distinct("sku",{buyer:req.user.id}),
    orders: await Order.find({ buyer: req.user.id }).sort("-createdAt"),
  }),
);
app.post("/api/customer/profile",async(req,res)=>{
  const {name,phone,addresses}=req.body;
  function mobile(n){
    check(typeof n==="string" && /^\d{10}$/.test(n),"Enter a 10-digit mobile number");
    return n;
  }
  check(Array.isArray(addresses)&&addresses.length<=12,"Save up to 12 addresses");
  const saved=addresses.map(a=>({
    label:field(a?.label,1,40), address:field(a?.address,8,500), phone:mobile(a?.phone)
  }));
  await User.updateOne({_id:req.user.id},{$set:{
    name:field(name),phone:phone===""?"":mobile(phone),addresses:saved
  }});
  res.sendStatus(204);
});

app.post("/api/customer/orders/:id/cancel",async(req,res)=>{
  check(/^[a-f0-9]{24}$/i.test(req.params.id),"Invalid order");
  const order=await Order.findOneAndUpdate(
    {_id:req.params.id,buyer:req.user.id,status:"Placed"},
    {$set:{status:"Cancelled"},$push:{events:{status:"Cancelled",at:new Date()}}}
  );
  check(order,"This order can no longer be cancelled",409);
  await restoreStock(order.items);
  res.sendStatus(204);
});

app.post("/api/customer/reviews",async(req,res)=>{
  const {sku,stars,text}=req.body;
  check(Number.isSafeInteger(sku)&&Number.isInteger(stars)&&stars>=1&&stars<=5,"Choose 1 to 5 stars");
  const purchased=await Order.exists({buyer:req.user.id,status:"Delivered","items.sku":sku});
  check(purchased,"Only delivered purchases can be reviewed",403);
  await Rating.create({
    purchaseKey:req.user.id+":"+sku,buyer:req.user.id,name:req.user.name.split(/\s+/)[0],
    sku,stars,text:field(text,1,600),
  });
  res.sendStatus(201);
});

app.post("/api/basket", async (req, res) => {
  const { cart, wishlist } = req.body;
  check(
    Array.isArray(cart) &&
      Array.isArray(wishlist) &&
      cart.length <= 200 &&
      wishlist.length <= 200,
  );
  const valid = await Product.distinct("id", await availableProducts(User));
  check(
    cart.every(
      (i) =>
        valid.includes(i?.sku) &&
        Number.isInteger(i.qty) &&
        i.qty > 0 &&
        i.qty <= 99,
    ) && wishlist.every((id) => valid.includes(id)),
  );
  check(new Set(cart.map((i) => i.sku)).size === cart.length);
  await User.updateOne(
    { _id: req.user.id },
    { cart: cart.map(({ sku, qty }) => ({ sku, qty })), wishlist },
  );
  res.sendStatus(204);
});
app.post("/api/orders", limited, async (req, res) => {
  const { key, total, lines } = req.body;
  const address = field(req.body.address, 8, 500),
    phone = field(req.body.phone);
  check(
    /^\d{10}$/.test(phone) && /^[a-f0-9-]{36}$/.test(field(key)),
    "Check your phone number",
  );
  const available = await availableProducts(User);
  const items = [];
  for (const { sku, qty } of req.user.cart) {
    const product = await Product.findOne({ id: sku, ...available });
    check(product && (product.stock == null || product.stock >= qty), "Stock changed. Check your cart.", 409);
    items.push({
      sku,
      qty,
      tracked: product.stock != null,
      seller: product.seller,
      farmer: product.farmer,
      name: product.name,
      unit: product.unit,
      price: product.price,
    });
  }
  check(
    Array.isArray(lines) && lines.length === items.length &&
      items.every(({sku, qty, price}, index) => {
        const line = lines[index];
        return line?.sku === sku && line.qty === qty && line.price === price;
      }) &&
      items.length &&
      items.reduce((sum, i) => sum + i.price * i.qty, 0) === total,
    "Cart changed. Refresh and review your order.",
    409,
  );
  let pin;
  const {pinLat,pinLng}=req.body;
  if(pinLat!==undefined || pinLng!==undefined){
    const valid=(s,bound)=>typeof s==="string" && /^-?\d{1,3}(?:\.\d{1,6})?$/.test(s) && Math.abs(Number(s))<=bound;
    check(valid(pinLat,90)&&valid(pinLng,180),"Choose a valid delivery pin");
    pin={lat:Number(pinLat),lng:Number(pinLng)};
  }
  const draft = {pin,commissionBps:await commissionRate(),key, items, total, address, phone, buyer:req.user.id, customer:req.user.name};
  if (req.body.payment === "razorpay") {
    // Keep online order identifiers in a separate namespace from COD keys.
    draft.key = "rzp-" + randomBytes(16).toString("hex");
    return res.status(201).json(await payments.begin(draft, req.user));
  }
  check(!req.body.payment || req.body.payment === "cod", "Unknown payment method");
  res.status(201).json(await place(draft));
});

async function place(draft) {
  const {items,buyer} = draft;
  if (draft.payment) {
    const available = await availableProducts(User);
    for (const item of items) {
      const current = await Product.findOne({id:item.sku,...available});
      check(current && current.price === item.price && (current.stock != null) === item.tracked,
        "Listing changed",409);
    }
  }
  // Standalone MongoDB supports atomic per-product updates. Undo earlier
  // deductions if a later item sells out or the order insert fails.
  const reserved = [];
  let order;
  try {
    for (const item of items.filter((i) => i.tracked)) {
      const result = await Product.updateOne(
        {
          id: item.sku,
          archived: { $ne: true },
          price: item.price,
          stock: { $gte: item.qty },
        },
        { $inc: { stock: -item.qty }, ...movement("Order",-item.qty) },
      );
      check(
        result.modifiedCount,
        "Price or stock changed. Refresh your cart.",
        409,
      );
      reserved.push(item);
    }
    order = await Order.create({
      ...draft,
      status: "Placed",
      events:[{status:"Placed",at:new Date()}],
    });
  } catch (error) {
    await restoreStock(reserved);
    throw error;
  }
  // Leave a basket edited in another tab intact.
  const match = {_id:buyer,cart:{$size:items.length}};
  items.forEach(({sku,qty},index) => {
    match["cart."+index+".sku"] = sku;
    match["cart."+index+".qty"] = qty;
  });
  await User.updateOne(match, { cart: [] });
  return order;
}
app.use("/api/farmer", farmRoutes({ inventorySummary, Product, Order, User, check, field }));
app.use("/api/admin", (req, res, next) => {
  check(req.user.admin, "Admin access required", 403);
  next();
});
app.post("/api/admin/bulk-stock", async (req, res) => {
  res.json(await updateRestoredProducts(Product, req.body?.rows, check));
});
app.post("/api/admin/restore-products", async (req, res) => {
  res.json(await restorePreviousProducts(Product));
});
installSettlements(app,Order,check,field);
app.get("/api/admin", async (req, res) => {
  const orders=await Order.find().select("+ledger").sort("-createdAt").lean();
  res.json({
    inventory:await inventorySummary(Product,{}),
    commissionBps:await commissionRate(),
    shares:orders.flatMap(o=>shares(o)),
    orders:orders.map(({ledger,...rest})=>rest),
    queries: await Inquiry.find().sort("-createdAt"),
    customers: await User.countDocuments(),
    farms: await User.find({ "farm.status": { $exists: true } })
      .select("name email farm")
      .sort("-updatedAt"),
  });
});
async function restoreStock(items) {
  for (const item of items.filter((i) => i.tracked))
    await Product.updateOne({ id: item.sku }, { $inc: { stock: item.qty }, $unset:{restockDate:1}, ...movement("Returned",item.qty) });
}
app.use("/api/admin/farms", manageFarms({ User, Product, field, check }));
app.post("/api/admin/orders/:id", async (req, res) => {
  const { status } = req.body;
  check(
    ["Placed", "Packed", "Shipped", "Delivered", "Cancelled"].includes(status),
  );
  const previous = await Order.findOneAndUpdate(
    { _id: req.params.id, status: { $nin: ["Cancelled", "Delivered"] } },
    { $set:{status}, $push:{events:{status,at:new Date()}} },
  );
  check(previous, "Order already closed", 409);
  if (status === "Cancelled") await restoreStock(previous.items);
  res.sendStatus(204);
});
app.post("/api/admin/queries/:id", async (req, res) => {
  await Inquiry.findByIdAndUpdate(req.params.id, { resolved: true });
  res.sendStatus(204);
});
app.use(
  "/api/admin/products",
  inventoryRoutes({ Product, User, field, check }),
);
app.use((err, req, res, next) => {
  const status = err.code === 11000 ? 409 : err.status || 500;
  if (status === 500) console.error(err.message);
  res
    .status(status)
    .send(
      err.code === 11000
        ? "Already submitted or data changed"
        : status >= 500
          ? "Server error"
          : err.message,
    );
});
const server = app.listen(process.env.PORT || 5000, production ? "0.0.0.0" : "127.0.0.1", () =>
  console.log("API ready"),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, async () => {
    server.close();
    await mongoose.disconnect();
    await local?.stop({ doCleanup: false });
    process.exit();
  });
