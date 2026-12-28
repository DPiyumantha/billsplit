// @vitest-environment node
//
// These two scenarios need a fresh module instance (so the internal
// `ttlIndexPromise` cache starts `undefined`) and mock the MongoDB driver's
// prototype methods to force failures that are impractical to trigger
// deterministically against a real single-node mongodb-memory-server. They
// live in their own file (rather than tests/lib/rate-limit.test.ts) so
// Vitest's per-file module isolation gives each test a clean module graph
// without resorting to vi.resetModules() tricks.
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { Collection, MongoClient, MongoServerError, type Db } from "mongodb";
import { checkRateLimit } from "@/lib/rate-limit";

let mongod: MongoMemoryServer;
let client: MongoClient;
let db: Db;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  client = await new MongoClient(mongod.getUri()).connect();
  db = client.db();
}, 120_000);

afterAll(async () => {
  await client?.close();
  await mongod?.stop();
});

test("retries TTL index creation on the next call instead of caching a transient failure forever", async () => {
  const originalCreateIndex = Collection.prototype.createIndex;
  const spy = vi
    .spyOn(Collection.prototype, "createIndex")
    .mockImplementationOnce(async () => {
      throw new Error("transient Mongo blip");
    });

  await expect(checkRateLimit(db, "ttl-retry-key", 5, 10_000)).rejects.toThrow(
    "transient Mongo blip"
  );

  // Second call must not reuse a cached rejection — it should attempt
  // createIndex again (via the real implementation this time) and succeed.
  spy.mockImplementation(function (this: Collection, ...args: Parameters<typeof originalCreateIndex>) {
    return originalCreateIndex.apply(this, args);
  });

  await expect(checkRateLimit(db, "ttl-retry-key", 5, 10_000)).resolves.toBe(true);

  spy.mockRestore();
});

test("retries once and still resolves to a boolean when the upsert hits a duplicate-key error on a brand-new key", async () => {
  const originalFindOneAndUpdate = Collection.prototype.findOneAndUpdate;
  const spy = vi
    .spyOn(Collection.prototype, "findOneAndUpdate")
    .mockImplementationOnce(async () => {
      // Simulates the loser of a concurrent first-contact race: another
      // request's insert for the same brand-new _id "won" just before this
      // one's upsert tried to match "no document exists" and insert too.
      throw new MongoServerError({ message: "E11000 duplicate key error", code: 11000 });
    });

  await expect(checkRateLimit(db, "dup-key-race", 5, 10_000)).resolves.toBe(true);
  expect(spy).toHaveBeenCalledTimes(2);

  spy.mockRestore();

  const doc = await db
    .collection<{ _id: string; count: number }>("rate_limits")
    .findOne({ _id: "dup-key-race" });
  // The mocked first attempt never reached the database, so the retry's
  // real findOneAndUpdate is what actually created the document: count 1.
  expect(doc?.count).toBe(1);
});

test("a non-duplicate-key error from the upsert is not swallowed or retried", async () => {
  const spy = vi
    .spyOn(Collection.prototype, "findOneAndUpdate")
    .mockImplementationOnce(async () => {
      throw new MongoServerError({ message: "some other server error", code: 50 });
    });

  await expect(checkRateLimit(db, "other-error-key", 5, 10_000)).rejects.toThrow(
    "some other server error"
  );
  expect(spy).toHaveBeenCalledTimes(1);

  spy.mockRestore();
});
