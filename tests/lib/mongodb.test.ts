// @vitest-environment node
import { afterAll, beforeAll, expect, test } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import type { Db, MongoClient } from "mongodb";

let mongod: MongoMemoryServer;
let getDb: () => Promise<Db>;
let clientPromise: Promise<MongoClient>;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri();
  // Import after MONGODB_URI is set: the module reads it when it is loaded.
  ({ getDb, clientPromise } = await import("@/lib/mongodb"));
}, 120_000);

afterAll(async () => {
  if (clientPromise) await (await clientPromise).close();
  await mongod?.stop();
});

test("getDb returns the same cached connection across calls", async () => {
  const db1 = await getDb();
  const db2 = await getDb();
  expect(db1).toBe(db2);
});

test("clientPromise resolves to the client backing getDb", async () => {
  const client = await clientPromise;
  const db = await getDb();
  expect(db.client).toBe(client);
});
