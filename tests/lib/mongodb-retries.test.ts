// @vitest-environment node
//
// Needs a fresh module instance (so the internal `cachedClientPromise` /
// `cachedDbPromise` caches start `undefined`) and mocks the MongoDB driver's
// `connect` to force a failure that's impractical to trigger deterministically
// against a real single-node mongodb-memory-server. Lives in its own file
// (rather than tests/lib/mongodb.test.ts) so Vitest's per-file module
// isolation gives a clean module graph without vi.resetModules() tricks —
// same rationale as tests/lib/rate-limit-retries.test.ts.
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";

let mongod: MongoMemoryServer;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
}, 120_000);

afterAll(async () => {
  await mongod?.stop();
});

test("a failed first connection does not permanently break getDb for the rest of the process", async () => {
  process.env.MONGODB_URI = mongod.getUri();

  const spy = vi.spyOn(MongoClient.prototype, "connect").mockImplementationOnce(async () => {
    throw new Error("transient network blip");
  });

  // Import after the mock is installed and MONGODB_URI is set: the module
  // reads the URI and opens its first connection attempt (for the eagerly
  // evaluated `clientPromise` export) as soon as it's loaded.
  const { getDb, clientPromise } = await import("@/lib/mongodb");

  // Explicitly await the same rejected promise the module cached, so its
  // reset-the-cache `.catch` handler (attached before this one) is
  // guaranteed to have already run by the time we move on.
  await expect(clientPromise).rejects.toThrow("transient network blip");

  // The mocked failure only fires once: this call opens a fresh connection
  // with the real implementation and must succeed rather than replaying the
  // stale cached rejection forever.
  const db = await getDb();
  expect(db).toBeDefined();

  spy.mockRestore();
  await (db as Db & { client: MongoClient }).client.close();
});
