// Run from the project root with Node 24. No application startup or seeding.
import { MongoMemoryServer } from "mongodb-memory-server-core";
import mongoose from "mongoose";
import { config } from "dotenv";
import {
  cp,
  mkdir,
  mkdtemp,
  rm,
  stat,
  writeFile,
  readFile,
} from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import { homedir, tmpdir } from "node:os";
import { isDeepStrictEqual } from "node:util";
import { createConnection } from "node:net";

const root = dirname(fileURLToPath(import.meta.url));
config({ path: join(root, ".env"), quiet: true });
const { MongoClient, BSON } = mongoose.mongo;
const names = [
  "users",
  "products",
  "farmers",
  "reviews",
  "ratings",
  "orders",
  "inquiries",
  "demos",
  "paymentattempts",
  "commissionpolicies",
];
const folder = join(homedir(), "KisaanBackups");
const mode = process.argv[2];
function requireSafe(ok, message) {
  if (!ok) throw new Error(message, { cause: "safe" });
}
async function backup() {
  requireSafe(
    !process.env.MONGODB_URI,
    "MONGODB_URI already set. Check which database is active first.",
  );
  const source = join(root, ".data");
  requireSafe(
    await stat(join(source, "WiredTiger")).then(
      (s) => s.isFile(),
      () => false,
    ),
    "Cannot find backend/.data/WiredTiger. Check the project folder.",
  );
  const running = await new Promise((resolve) => {
    const socket = createConnection({
      host: "127.0.0.1",
      port: Number(process.env.PORT || 5000),
    });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });
  requireSafe(
    !running,
    "Stop npm run dev first, wait for the server to exit and retry.",
  );
  const temp = await mkdtemp(join(tmpdir(), "kisaan-copy-"));
  let server, client;
  try {
    const dbPath = join(temp, "data");
    await cp(source, dbPath, {
      recursive: true,
      filter: (path) => path !== join(source, "session-key"),
    });
    server = await MongoMemoryServer.create({
      binary: { version: "8.0.12" },
      instance: { dbPath, storageEngine: "wiredTiger", ip: "127.0.0.1" },
    });
    client = new MongoClient(server.getUri());
    const db = client.db("kisaan");
    const collections = await db
      .listCollections({}, { nameOnly: true })
      .toArray();
    requireSafe(
      collections.every(
        (c) =>
          names.includes(c.name) ||
          c.name === "sessions" ||
          c.name.startsWith("system."),
      ),
      "Unexpected collection. Check the database before proceeding.",
    );
    requireSafe(
      (await db.collection("users").countDocuments()) > 0,
      "No user accounts found. Check your local database.",
    );
    await mkdir(folder, { recursive: true, mode: 0o700 });
    const id = new Date().toISOString().replace(/[:.]/g, "-");
    const out = join(folder, id);
    await mkdir(out, { mode: 0o700 });
    const records = {};
    for (const name of names) {
      const projection =
        name === "users"
          ? { resetHash: 0, resetUntil: 0, verifyHash: 0, verifyUntil: 0 }
          : {};
      let count = 0;
      for await (const doc of db.collection(name).find({}, { projection })) {
        const file = join(out, name + "-" + count + ".bson");
        await writeFile(file, BSON.serialize(doc), { mode: 0o600, flag: "wx" });
        requireSafe(
          isDeepStrictEqual(BSON.deserialize(await readFile(file)), doc),
          "Backup verification failed.",
        );
        count++;
      }
      records[name] = count;
      console.log(name, count);
    }
    await writeFile(join(out, "manifest.json"), JSON.stringify(records), {
      mode: 0o600,
    });
    console.log("Backup verified. Keep this folder private:", out);
    console.log("Backup ID:", id);
  } finally {
    await client?.close();
    await server?.stop();
    await rm(temp, { recursive: true, force: true, maxRetries: 5 });
  }
}

async function copyToEmpty(db, id) {
  requireSafe(
    /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z$/.test(id),
    "Provide the exact backup ID.",
  );
  const path = join(folder, id);
  const counts = JSON.parse(
    await readFile(join(path, "manifest.json"), "utf8"),
  );
  requireSafe(
    counts.users > 0 &&
      names.every((n) => Number.isSafeInteger(counts[n]) && counts[n] >= 0),
    "Incomplete backup.",
  );
  async function read(name, i) {
    return BSON.deserialize(
      await readFile(join(path, name + "-" + i + ".bson")),
    );
  }
  for (const name of names)
    for (let i = 0; i < counts[name]; i++) await read(name, i);
  requireSafe(
    !(await db.listCollections().toArray()).length,
    "Destination is not empty. Nothing was copied.",
  );
  for (const name of names) {
    if (!counts[name]) continue;
    await db.createCollection(name);
    const target = db.collection(name);
    for (let i = 0; i < counts[name]; i++) {
      const doc = await read(name, i);
      await target.insertOne(doc);
      requireSafe(
        isDeepStrictEqual(await target.findOne({ _id: doc._id }), doc),
        "Read-back failed. Do not switch databases.",
      );
    }
    requireSafe(
      (await target.countDocuments()) === counts[name],
      "Counts differ. Do not switch databases.",
    );
    console.log(name, counts[name], "verified");
  }
  console.log("Copy verified. Your local database is unchanged.");
}

async function main() {
  if (mode === "backup") return backup();
  requireSafe(["check", "copy"].includes(mode), "Use backup, check or copy.");
  const uri = process.env.ATLAS_MIGRATION_URI;
  requireSafe(
    /^mongodb\+srv:\/\/[^@/]+@[a-zA-Z0-9.-]+\.mongodb\.net\/kisaan_staging(\?|$)/.test(
      uri || "",
    ),
    "Set ATLAS_MIGRATION_URI for the kisaan_staging database in backend/.env.",
  );
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 12000,
    tls: true,
  });
  try {
    const db = client.db("kisaan_staging");
    await db.command({ ping: 1 });
    if (mode === "check")
      console.log(
        "Atlas connected. Collections:",
        (await db.listCollections().toArray()).length,
      );
    else await copyToEmpty(db, process.argv[3]);
  } finally {
    await client.close();
  }
}
main().catch((e) => {
  console.error(
    e.cause === "safe"
      ? e.message
      : "Operation stopped. Check the database connection, permissions and disk space. Keep your local settings. Error type: " +
          e.name,
  );
  process.exitCode = 1;
});
