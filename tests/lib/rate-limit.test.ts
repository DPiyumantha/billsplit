// @vitest-environment node
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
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

beforeEach(async () => {
  await db.collection("rate_limits").deleteMany({});
  // Only fake Date: real setTimeout/setInterval must keep working so the
  // in-memory MongoDB driver's async I/O isn't blocked by frozen timers.
  vi.useFakeTimers({ toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
});

test("N calls within the window and under the limit all return true", async () => {
  for (let i = 0; i < 5; i++) {
    expect(await checkRateLimit(db, "key-a", 5, 10_000)).toBe(true);
  }
});

test("the (limit + 1)th call in the same window returns false", async () => {
  for (let i = 0; i < 5; i++) {
    expect(await checkRateLimit(db, "key-b", 5, 10_000)).toBe(true);
  }
  expect(await checkRateLimit(db, "key-b", 5, 10_000)).toBe(false);
});

test("a call after the window has elapsed resets the count and returns true", async () => {
  for (let i = 0; i < 5; i++) {
    expect(await checkRateLimit(db, "key-c", 5, 10_000)).toBe(true);
  }
  expect(await checkRateLimit(db, "key-c", 5, 10_000)).toBe(false);

  vi.setSystemTime(Date.now() + 10_001);

  expect(await checkRateLimit(db, "key-c", 5, 10_000)).toBe(true);
});
