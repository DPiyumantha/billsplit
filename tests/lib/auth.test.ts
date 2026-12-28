// @vitest-environment node
import { afterAll, beforeAll, expect, test } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import type { authConfig as AuthConfigType } from "@/lib/auth";

let mongod: MongoMemoryServer;
let authConfig: typeof AuthConfigType;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri();
  process.env.AUTH_SECRET = "test-secret";
  process.env.GOOGLE_CLIENT_ID = "test-client-id";
  process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
  // Import after env vars are set: lib/auth.ts (via lib/mongodb.ts) reads them when loaded.
  ({ authConfig } = await import("@/lib/auth"));
}, 120_000);

afterAll(async () => {
  const { clientPromise } = await import("@/lib/mongodb");
  await (await clientPromise).close();
  await mongod?.stop();
});

test("auth config uses Google provider and jwt sessions", () => {
  expect(authConfig.providers.some((p) => "id" in p && p.id === "google")).toBe(true);
  expect(authConfig.session?.strategy).toBe("jwt");
});
