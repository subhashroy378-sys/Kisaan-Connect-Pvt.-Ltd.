import { readFileSync } from "node:fs";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID, createHmac } from "node:crypto";
import { fileURLToPath } from "node:url";

test("buyer isolation, checkout, persistence and admin", async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "kisaan-"));
  // Windows can terminate a child without running its SIGTERM handler.
  // Keep the isolated database alive while restarting just the API.
  let database;
  let server;
  async function stop() {
    if (server && server.exitCode === null && !server.signalCode) {
      const exited = once(server, "exit");
      server.kill();
      await exited;
    }
  }
  t.after(async () => {
    try {
      await stop();
    } finally {
      await database?.stop();
      rmSync(cwd, { recursive: true, force: true, maxRetries: 5 });
    }
  });
  database = await MongoMemoryServer.create({
    binary: { version: "8.0.12" },
    instance: { storageEngine: "wiredTiger" },
  });
  const testUri = database.getUri("kisaan_test");
  async function start(admin = "") {
    server = spawn(
      process.execPath,
      ["--import",new URL("./payment-fixture.js",import.meta.url).href,fileURLToPath(new URL("./server.js", import.meta.url))],
      {
        cwd,
        env: {
          ...process.env,
          NODE_ENV: "test",
          RESEND_API_KEY: "",
          RAZORPAY_KEY_ID:"rzp_test_fixture", RAZORPAY_KEY_SECRET:"fixture",
          MONGODB_URI: testUri,
          SESSION_SECRET: "only-used-in-integration-test",
          SEED_DEMO: "true",
          PORT: "15085",
          PROMOTE_USER_ID: admin,
        },
        stdio: ["ignore", "pipe", "inherit"],
      },
    );
    for await (const line of server.stdout) {
      if (line.toString().includes("API ready")) return;
    }
    throw Error("API startup failed");
  }
  await start();
  let cookie = "";
  async function call(path, body, status = 200) {
    const r = await fetch("http://127.0.0.1:15085/api/" + path, {
      method: body ? "POST" : "GET",
      headers: { cookie, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    assert.equal(r.status, status, path);
    if (r.headers.has("set-cookie"))
      cookie = r.headers.get("set-cookie").split(";")[0];
    if (r.headers.get("content-type")?.includes("json")) return r.json();
  }
  const buyer = {
    email: "buyer@example.com",
    name: "Buyer",
    password: "test-password",
  };
  await call("auth/signup", buyer);
  await call("admin", null, 403);
  await call("admin/restore-products", {}, 403);
  await call("admin/bulk-stock", {}, 403);
  await call("basket", { cart: [{ sku: 1, qty: 2 }], wishlist: [1] }, 204);
  const values = {
    phone: "9999999999",
    address: "Example 123",
    lines: [{sku:1,qty:2,price:45}],
    key: randomUUID(),
  };
  await call("orders", { ...values, total: 1 }, 409);
  await call("orders", {...values,total:90,pinLat:"91",pinLng:"70"},400);
  await call("orders", {...values,total:90,pinLat:"12"},400);
  const pinned=await call("orders", { ...values, total: 90,pinLat:"18.5204",pinLng:"73.8567" }, 201);
  assert.deepEqual(pinned.pin,{lat:18.5204,lng:73.8567});
  const first = cookie;
  cookie = "";
  await call("contact", {cName:"Shopper", cEmail:"shopper@example.com", cMsg:"Delivery question"}, 201);
  await call("auth/signup", { ...buyer, email: "second@example.com" });
  const second = await call("me");
  assert.equal(second.orders.length, 0);
  await stop();
  await start(second._id);
  const admin = await call("admin");
  assert(admin.queries.some(q => q.message === "Delivery question"));
  assert.equal((await call("me"))._id, second._id, "Test account survived the API restart");
  const adminCookie = cookie;
  assert.equal(admin.orders.length, 1);
  const listing = {
    name: "Mangoes",
    farmer: "Example",
    category: "fruits",
    img: "https://example.com/fruit.jpg",
    price: 60,
    unit: "kg",
    stock: 2,
  };
  const path = "admin/products";
  await call(path, { ...listing, stock: -1 }, 400);
  await call(path, listing, 201);
  const product = async () =>
    (await call("catalog")).products.find((p) => p.name === "Mangoes");
  const p = await product(),
    edit = path + "/" + p._id;
  await call(edit, { ...p, price: 70 }, 204);
  await call(edit, p, 409);
  const updated = await product();
  assert.equal(updated.price, 70);
  const basket = { cart: [{ sku: p.id, qty: 2 }], wishlist: [p.id] };
  await call("basket", basket, 204);
  // A matching total alone cannot identify the basket reviewed in another tab.
  await call("orders", {...values, total:140, lines:[{sku:p.id,qty:1,price:140}]},409);
  assert.equal((await product()).stock, 2);
  const startPayment = () => call("orders", {...values,key:randomUUID(),payment:"razorpay",
    total:140,lines:[{sku:p.id,qty:2,price:70}]},201);
  const verify = (gateway,callback,status) => call("payments/check",{gateway,callback},status);
  const failed = await startPayment();
  assert.equal(failed.amount,14000);
  assert.equal((await verify(failed.order_id)).state,"Failed");
  await verify((await startPayment()).order_id,undefined,424);
  const {order_id} = await startPayment();
  const callback = {razorpay_order_id:order_id,razorpay_payment_id:"pay_Test",
    razorpay_signature:createHmac("sha256","fixture").update(order_id+"|pay_Test").digest("hex")};
  await verify(order_id,{...callback,razorpay_signature:"0".repeat(64)},400);
  cookie=first;
  await verify(order_id,undefined,404);
  cookie=adminCookie;
  assert.equal((await product()).stock,2);
  assert.equal((await call("me")).cart.length,1);
  const paid = await verify(order_id,callback);
  assert.equal(paid.order.payment.method,"upi");
  assert.equal((await verify(order_id)).order._id,paid.order._id);
  assert.equal((await product()).stock,0);
  assert.equal((await call("me")).cart.length,0);
  await call("customer/orders/"+paid.order._id+"/cancel",{},204);
  assert.equal((await product()).stock,2);
  await call("basket", basket, 204);
  const late = await startPayment();
  const placed = await call(
    "orders",
    { ...values, key: randomUUID(), total: 140, lines:[{sku:p.id,qty:2,price:70}] },
    201,
  );
  assert.equal((await product()).stock, 0);
  assert.equal((await verify(late.order_id)).state,"Needs review");
  assert.equal((await product()).stock,0);
  await call(edit, updated, 409);
  await call("basket", basket, 204);
  await call("orders", { ...values, key: randomUUID(), total: 140, lines:[{sku:p.id,qty:2,price:70}] }, 409);
  const cancel = "admin/orders/" + placed._id;
  await call(cancel, { status: "Cancelled" }, 204);
  await call(cancel, { status: "Cancelled" }, 409);
  assert.equal((await product()).stock, 2);
  await call(edit + "/delete", await product(), 204);
  assert.equal(await product(), undefined);
  const history = await call("me");
  assert.equal(history.cart.length, 0);
  assert.equal(history.wishlist.length, 0);
  assert.equal(history.orders[0].items[0].price, 70);
  await call("admin/orders/" + admin.orders[0]._id, { status: "Packed" }, 204);
  cookie = first;
  const me = await call("me");
  assert.equal(me.orders[0].status, "Packed");
  assert.equal(me.cart.length, 0);
  assert.deepEqual(me.wishlist, [1]);
  await call("logout", {}, 204);
  await call("auth/login", { ...buyer, password: "bad-password" }, 401);
  await call("auth/login", buyer);
  assert.equal((await call("me")).orders.length, 1);
  const loggedInBuyer = cookie;
  const profile={name:"Updated Buyer",phone:values.phone,
    addresses:[{label:"Home",address:values.address,phone:values.phone}]};
  await call("customer/profile",{...profile,admin:true},204);
  assert.equal((await call("me")).addresses[0].label,"Home");
  await call("admin",null,403);
  await call("customer/profile",{...profile,phone:"12"},400);
  await call("customer/reviews",{sku:1,stars:5,text:"Early"},403);
  await call("customer/orders/"+me.orders[0]._id+"/cancel",{},409);
  cookie = adminCookie;
  const manager = cookie;
  const farm = {
    name: "Sunrise Farm",
    loc: "Pune",
    address: "Private house 123",
    crops: "Tomatoes, onions",
  };
  async function apply(email) {
    cookie = "";
    await call("auth/signup", { ...buyer, email });
    await call("farmer/apply", farm, 201);
    await call("farmer", null, 403);
    const id = (await call("me"))._id,
      session = cookie;
    cookie = manager;
    await call("admin/farms/" + id, { status: "Approved" }, 204);
    cookie = session;
    return session;
  }
  const a = await apply("a@example.com");
  const upload =
    "data:image/png;base64," +
    readFileSync(new URL("../frontend/logo7884.png", import.meta.url)).toString(
      "base64",
    );
  await call(
    "farmer/products",
    { ...listing, upload: "data:image/png;base64,AAAA" },
    400,
  );
  await call("farmer/products", { ...listing, upload }, 201);
  const store = await call("catalog");
  assert(!JSON.stringify(store).includes(farm.address));
  const apple = store.products.find((p) => p.seller);
  assert.equal(apple.farmer, farm.name);
  const photo = await fetch("http://127.0.0.1:15085" + apple.img);
  assert.equal(photo.headers.get("content-type"), "image/webp");
  const b = await apply("b@example.com");
  await call("farmer/products/" + apple._id, apple, 409);
  await call("farmer/products/" + apple._id + "/delete", apple, 409);
  await call("farmer/products", { ...listing, name: "Guava" }, 201);
  const guava = (await call("catalog")).products.find(
    (p) => p.name === "Guava",
  );
  cookie = loggedInBuyer;
  await call(
    "basket",
    {
      cart: [
        { sku: apple.id, qty: 1 },
        { sku: guava.id, qty: 2 },
      ],
      wishlist: [],
    },
    204,
  );
  const mixed = await call(
    "orders",
    { ...values, key: randomUUID(), total: 180,pinLat:"18.5",pinLng:"73.8", lines:[{sku:apple.id,qty:1,price:60},{sku:guava.id,qty:2,price:60}] },
    201,
  );
  cookie = manager;
  assert.equal(mixed.commissionBps,1000);
  const change={order:mixed._id,seller:apple.seller,kind:"Settled",reference:"Example-001",test:false};
  await call("admin/settlements",change,409);
  await call("admin/commission",{bps:10001},400);
  await call("admin/commission",{bps:1250},204);
  await call("admin/orders/" + mixed._id, { status: "Delivered" }, 204);
  for (const [session, amount] of [
    [a, 60],
    [b, 120],
  ]) {
    cookie = session;
    const result = await call("farmer");
    assert.equal(result.shares.length,1);
    assert.equal(result.shares[0].fee,amount*10);
    assert.equal(result.shares[0].net,amount*90);
    assert.equal(result.shares[0].state,"Pending");
    assert.equal(result.commissionBps,1250);
    await call("admin/settlements",change,403);
    assert.equal(result.orders[0].total, amount);
    assert.equal(result.orders[0].items.length, 1);
    assert.equal(result.orders[0].status, "Delivered");
    assert(!result.orders[0].phone);
    assert(!result.orders[0].pin);
    await call("admin", null, 403);
  }

  cookie = manager;
  await call("admin/settlements",{...change,test:true},409);
  await call("admin/settlements",change,204);
  await call("admin/settlements",change,409);
  cookie=a;
  assert.equal((await call("farmer")).shares[0].state,"Settled");
  cookie=b;
  assert(!JSON.stringify(await call("farmer")).includes(change.reference));
  cookie=manager;
  await call("admin/settlements",{...change,kind:"Refunded"},204);
  const balance=async()=> (await call("admin")).shares.find(x=>x.order===mixed._id&&x.seller===apple.seller);
  assert.equal((await balance()).state,"Recovery due");
  await call("admin/settlements",{...change,kind:"Recovered",reference:""},204);
  assert.match((await balance()).history.at(-1).reference,/^KC-REC-/);
  assert.equal((await balance()).state,"Recovered");
  cookie=loggedInBuyer;
  assert(!JSON.stringify(await call("me")).includes(change.reference));
  const review={sku:apple.id,stars:5,text:"Fresh harvest"};
  await call("customer/reviews",review,201);
  await call("customer/reviews",review,409);
  const posted=(await call("catalog")).ratings.find(r=>r.sku===apple.id);
  assert.equal(posted.text,review.text);
  assert.equal(posted.buyer,undefined);
  await call("basket",{cart:[{sku:apple.id,qty:1}],wishlist:[]},204);
  const fresh=await call("orders",{...values,key:randomUUID(),total:60,lines:[{sku:apple.id,qty:1,price:60}]},201);
  assert.equal(fresh.commissionBps,1250);
  const cancelPath="customer/orders/"+fresh._id+"/cancel";
  cookie=b;
  await call(cancelPath,{},409);
  cookie=loggedInBuyer;
  await call(cancelPath,{},204);
  await call(cancelPath,{},409);
  const cancelled=(await call("me")).orders.find(o=>o._id===fresh._id);
  assert.equal(cancelled.events.at(-1).status,"Cancelled");
  cookie=manager;
  assert.equal((await call("admin")).shares.find(s=>s.order===fresh._id).state,"Cancelled");
  const farmPath = "admin/farms/" + apple.seller;
  await call(farmPath + "/edit", { ...farm, current:"Approved", name:"Valley Farm" }, 204);
  const listingForA = async () => (await call("catalog")).products.find(p => p.id === apple.id);
  assert.equal((await listingForA()).farmer, "Valley Farm");
  await call(farmPath, {current:"Approved",status:"Suspended"}, 204);
  assert.equal(await listingForA(), undefined);
  cookie = a;
  await call("farmer", null, 403);
  await call("farmer/apply", farm, 409);
  cookie = manager;
  await call(farmPath, {current:"Suspended",status:"Approved"}, 204);
  assert.equal((await listingForA()).stock, 1);
  // Test-mode earnings have their own records and never enter COD balances.
  cookie=loggedInBuyer;
  await call("basket",{cart:[{sku:apple.id,qty:1}],wishlist:[]},204);
  const sandbox=await call("orders",{...values,key:randomUUID(),payment:"razorpay",
    total:60,lines:[{sku:apple.id,qty:1,price:60}]},201);
  cookie=manager;
  await call("admin/commission",{bps:1000},204);
  cookie=loggedInBuyer;
  const simulated=(await verify(sandbox.order_id)).order;
  cookie=manager;
  await call("admin/orders/"+simulated._id,{status:"Delivered"},204);
  const testShare=(await call("admin")).shares.find(row=>row.order===simulated._id);
  assert.equal(testShare.test,true);
  assert.equal(testShare.fee,750);
  const simulate={...change,order:simulated._id,reference:"Simulated"};
  await call("admin/settlements",simulate,409);
  await call("admin/settlements",{...simulate,test:true,reference:""},204);
  const receipt = (await call("admin")).shares.find(r=>r.order===simulated._id).history[0];
  assert.match(receipt.reference,/^TEST-PAY-/);
  await call("admin/settlements",{...simulate,test:true,reference:""},409);
  cookie=a;
  const farmerView=await call("farmer");
  assert.equal(farmerView.shares.find(row=>row.test).state,"Settled");
  assert.equal(farmerView.shares.find(row=>row.order===mixed._id).state,"Recovered");
  cookie=manager;
  await call(farmPath, {current:"Approved",status:"Removed"}, 204);
  assert.equal(await listingForA(), undefined);
  cookie = a;
  await call("farmer", null, 403);
  assert.equal((await call("me")).farm?.status, undefined);
  cookie = manager;
  const self = "admin/farms/" + (await call("me"))._id;
  await call("farmer/apply", farm, 201);
  await call(self, {status:"Approved"}, 204);
  await call(self, {current:"Approved",status:"Removed"}, 204);
  const meAfter = await call("me");
  assert.equal(meAfter.admin, true);
  assert.equal(meAfter.farm?.status, undefined);
  assert.equal(meAfter.orders.length, history.orders.length);
  assert((await call("admin")).orders.some(o=>o._id===mixed._id));

  const restore = () => call("admin/restore-products", {});
  const products = async () => (await call("catalog")).products;
  assert.deepEqual(await restore(), { added: 0, skipped: 15 });
  // Reproduce the missing catalog only in this test's disposable MongoDB.
  const { MongoClient } = (await import("mongoose")).default.mongo;
  const fixture = await MongoClient.connect(testUri);
  try {
    await fixture.db().collection("products").deleteMany({ id: { $gte: 2, $lte: 16 } });
  } finally {
    await fixture.close();
  }
  const beforeRestore = await products();
  const results = await Promise.all([restore(), restore()]);
  assert.equal(results[0].added + results[1].added, 15);
  const restored = await products();
  assert.equal(restored.length, beforeRestore.length + 15);
  for (const old of beforeRestore)
    assert.deepEqual(restored.find(p => p.id === old.id), old);
  assert(restored.filter(p => p.id > 9000000000000).every(p => p.stock === 0 && p.img.startsWith("https://")));
  const spinach = restored.find(p => p.name === "Baby Spinach");
  assert.equal(spinach.price, 30);
  const watch = subscribe => call("restock",{sku:spinach.id,subscribe});
  assert.equal((await watch(true)).length,1);
  assert.equal((await watch(true)).length,1);
  assert.equal((await call("admin")).inventory[spinach.id].waiting,1);
  assert.equal((await watch(false)).length,0);
  await watch(true);
  const editSpinach="admin/products/"+spinach._id;
  await call(editSpinach,{...spinach,restockDate:"2000-01-01"},400);
  await call(editSpinach,{...spinach,restockDate:"2099-01-01"},204);
  Object.assign(spinach,(await products()).find(p=>p.id===spinach.id));
  assert.equal(spinach.restockDate,"2099-01-01");
  await call("admin/products/" + spinach._id, { ...spinach, name: "Spinach", stock: 7 }, 204);
  assert.deepEqual(await restore(), { added: 0, skipped: 15 });
  assert.equal((await products()).find(p => p.id === spinach.id).stock, 7);

  await call("restock",{sku:spinach.id,subscribe:true},409);
  await new Promise(resolve=>setTimeout(resolve,750));
  assert.equal((await call("me")).restocks[0].ready,true);
  assert.equal((await call("admin")).inventory[spinach.id].history.at(-1).quantity,7);
  assert.equal((await products()).find(p=>p.id===spinach.id).movements,undefined);
  await watch(false);
  const bulk = (rows, status) => call("admin/bulk-stock", { rows }, status);
  const batch = restored.filter(p => p.id > 9000000000000)
    .map(({ id, updatedAt }) => ({ id, updatedAt, stock: 100 }));
  await bulk([...batch.slice(1), { ...batch[0], id: 1 }], 400);
  await bulk([{ ...batch[0], stock: -1 }], 400);
  assert.deepEqual(await bulk(batch), { updated: 14, skipped: 1 });
  const afterBulk = await products();
  for (const p of restored) assert.equal(afterBulk.find(row => row.id === p.id).price, p.price);
  assert.equal(afterBulk.find(p => p.id === spinach.id).stock, 7);
  assert.equal(afterBulk.filter(p => p.id > 9000000000000 && p.stock === 100).length, 14);
  for (const old of beforeRestore)
    assert.deepEqual(afterBulk.find(p => p.id === old.id), old);

  // Changing a password must not revoke the current account's admin role.
  const oldSession = cookie;
  const nextPassword = "Different-passphrase-42";
  await call("security/change", {current:"wrong-pass",password:nextPassword},403);
  await call("security/change", {current:buyer.password,password:nextPassword},200);
  const freshSession = cookie;
  assert.equal((await call("me")).admin,true);
  cookie = oldSession;
  assert.equal(await call("me"),null);
  cookie = freshSession;
  await call("logout",{},204);
  await call("auth/login",{email:second.email,password:buyer.password},401);
  await call("auth/login",{email:second.email,password:nextPassword});
  assert.equal((await call("me"))._id,second._id);
});

test("production Razorpay tests are receipts for signed-in shoppers only", async t => {
  const { testPayments } = await import("./payments.js");
  const previous = process.env;
  t.after(() => { process.env = previous; });
  process.env = { ...previous, NODE_ENV: "production",
    RAZORPAY_KEY_ID: "rzp_test_fixture", RAZORPAY_KEY_SECRET: "fixture" };
  let verify, receipt, writes = 0, status = "created";
  const lineId = "1234567890abcdef12345678";
  const options = {
    app: { post: (_, __, fn) => { verify = fn; } },
    model: () => ({
      create: data => { receipt = data; },
      findOne: ({ buyer }) => buyer === receipt.buyer ? receipt : null,
      updateOne: (_, data) => Object.assign(receipt, data),
    }),
    check: (ok, message) => { if (!ok) throw Error(message); },
    field: value => value,
    User: { updateOne(match, update) {
      assert.deepEqual(match, {_id:"buyer",cart:{$size:1},"cart.0._id":lineId});
      assert.deepEqual(update, {$set:{cart:[]}});
      writes++;
    }},
    place: () => assert.fail("No store order allowed"),
  };
  const shopper = { id: "buyer", admin: false, cart: [{_id:lineId}] };
  const draft = { key: "test", total: 75, buyer: shopper.id, address: "private" };
  const api = testPayments(options);
  t.mock.method(globalThis, "fetch", async url => ({
    ok: true, json: async () => url.endsWith("/orders")
      ? { id: "order_test", amount: 7500, currency: "INR" }
      : { items: [{ id: "pay_test", order_id: "order_test", status,
          captured: true, amount: 7500, currency: "INR", method: "netbanking" }] }
  }));
  await assert.rejects(api.begin(draft, {}), /unavailable/);
  await api.begin(draft, shopper);
  assert.deepEqual(receipt.draft, { total: 75, key: "test" });
  const body = { gateway: receipt.gateway };
  await assert.rejects(verify({ user: {}, body }), /disabled/);
  await assert.rejects(verify({ user: { id: "other" }, body }), /not found/);
  const checkState = state => verify({user:shopper,body}, {json: result => assert.equal(result.state,state)});
  await checkState("Pending");
  status = "failed";
  await checkState("Failed");
  assert.equal(writes,0);
  status = "captured";
  await checkState("Captured");
  await checkState("Captured");
  assert.equal(writes,1);
  assert.equal(receipt.state, "Captured");
  process.env.RAZORPAY_KEY_ID = "rzp_live_fixture";
  assert.equal(testPayments(options).enabled, false);
});

test("enquiry alerts address only the sole verified admin", async () => {
  const { enquiryAlert } = await import("./enquiry-alert.js");
  const env = {MAIL_FROM:"sender@example.com", RESEND_API_KEY:"fixture"};
  const admins = [{email:"admin@example.com"}];
  const User = {find(query) {
    assert.deepEqual(query, {admin:true,emailVerified:true});
    return this;
  }, select(){return this}, limit(){return this}, lean(){return admins}};
  let calls = 0;
  const send = async (_, options) => {
    calls++;
    assert.deepEqual(JSON.parse(options.body).to, ["admin@example.com"]);
    return {ok:true};
  };
  assert.equal(await enquiryAlert(User,"1",env,send), "Email accepted by Resend");
  assert.equal(await enquiryAlert(User,"2",env,async()=>({ok:false})), "Email declined by Resend");
  assert.equal(await enquiryAlert(User,"3",env,async()=>{throw Error()}), "Email alert unconfirmed");
  admins.push({email:"another@example.com"});
  await enquiryAlert(User,"4",env,send);
  admins.length = 0;
  await enquiryAlert(User,"5",env,send);
  assert.equal(calls,1);
});

test("restock mail uses a stable delivery key and a single recipient", async () => {
  const {sendRestock}=await import("./restock.js");
  const env={MAIL_FROM:"shop@example.org",RESEND_API_KEY:"fixture"};
  const send=async (url,options)=>{
    assert.equal(options.headers["Idempotency-Key"],"restock-123");
    const message=JSON.parse(options.body);
    assert.deepEqual(message.to,["buyer@example.org"]);
    assert.match(message.text,/Spinach/);
    return {ok:true};
  };
  assert.equal(await sendRestock({_id:"123"},{name:"Spinach"},"buyer@example.org",env,send),true);
  assert.equal(await sendRestock({},{},"buyer@example.org",{},send),false);
});

test("Saathi routes settlement questions and filters by stock and price",async()=>{
  const {classify,findProducts,accounts}=await import("../frontend/saathi-model.mjs");
  for(const [q,label] of Object.entries({
    "how much is pending":"pending","recovery due":"recovery","what reference do I enter":"reference",
    "my commission":"commission","record refund":"refund","track order":"orders","stock alerts":"alert"
  })) assert.equal(classify(q),label,q);
  assert.match(accounts("pending",{rows:[{state:"Pending"}],stats:{"Pending payout":2700}}),/₹27/);
  const products=[{name:"Peas",price:50,stock:1},{name:"Beans",price:30,stock:0},{name:"Okra",price:80,stock:4}].map(p=>({...p,category:"vegetables"}));
  assert.deepEqual(findProducts("vegetables under ₹80",products),[products[0]]);
});
