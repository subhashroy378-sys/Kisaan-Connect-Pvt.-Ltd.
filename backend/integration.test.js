import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

test("buyer isolation, checkout, persistence and admin", async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "kisaan-"));
  let server;
  async function stop() {
    if (server && server.exitCode === null && !server.signalCode) {
      server.kill();
      await once(server, "exit");
    }
  }
  t.after(async () => {
    await stop();
    rmSync(cwd, { recursive: true, force: true });
  });
  async function start(admin = "") {
    server = spawn(
      process.execPath,
      [fileURLToPath(new URL("./server.js", import.meta.url))],
      {
        cwd,
        env: {
          ...process.env,
          NODE_ENV: "test",
          MONGODB_URI: "",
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
  await call("basket", { cart: [{ sku: 1, qty: 2 }], wishlist: [1] }, 204);
  const values = {
    phone: "9999999999",
    address: "Example 123",
    key: randomUUID(),
  };
  await call("orders", { ...values, total: 1 }, 409);
  await call("orders", { ...values, total: 90 }, 201);
  const first = cookie;
  cookie = "";
  await call("auth/signup", { ...buyer, email: "second@example.com" });
  const second = await call("me");
  assert.equal(second.orders.length, 0);
  await stop();
  await start(second._id);
  const admin = await call("admin");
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
  const placed = await call(
    "orders",
    { ...values, key: randomUUID(), total: 140 },
    201,
  );
  assert.equal((await product()).stock, 0);
  await call(edit, updated, 409);
  await call("basket", basket, 204);
  await call("orders", { ...values, key: randomUUID(), total: 140 }, 409);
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
});
