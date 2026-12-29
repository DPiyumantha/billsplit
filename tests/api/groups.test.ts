// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, test, vi, type Mock } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import type { Db, MongoClient } from "mongodb";

// Full mock: the real @/lib/auth module transitively imports @/lib/mongodb
// (for the MongoDBAdapter's clientPromise), which throws at import time
// unless MONGODB_URI is already set. Mocking it out avoids that entirely.
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

type MockSession = { user?: { email?: string | null } } | null;

let mongod: MongoMemoryServer;
let clientPromise: Promise<MongoClient>;
let getDb: () => Promise<Db>;
let mockAuth: Mock<() => Promise<MockSession>>;
let POST: typeof import("@/app/api/groups/route").POST;
let GET: typeof import("@/app/api/groups/route").GET;
let GET_GROUP: typeof import("@/app/api/groups/[id]/route").GET;
let createGroup: typeof import("@/lib/groups").createGroup;

let db: Db;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri();
  // Import after MONGODB_URI is set: lib/mongodb reads it when it is loaded.
  ({ getDb, clientPromise } = await import("@/lib/mongodb"));
  ({ auth: mockAuth } = (await import("@/lib/auth")) as unknown as {
    auth: Mock<() => Promise<MockSession>>;
  });
  ({ POST, GET } = await import("@/app/api/groups/route"));
  ({ GET: GET_GROUP } = await import("@/app/api/groups/[id]/route"));
  ({ createGroup } = await import("@/lib/groups"));
  db = await getDb();
}, 120_000);

afterAll(async () => {
  if (clientPromise) await (await clientPromise).close();
  await mongod?.stop();
});

beforeEach(async () => {
  await db.collection("groups").deleteMany({});
  await db.collection("expenses").deleteMany({});
  await db.collection("settlements").deleteMany({});
  await db.collection("rate_limits").deleteMany({});
  mockAuth.mockReset();
});

function postRequest(body: unknown): Request {
  return new Request("http://localhost/api/groups", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function getGroupRequest(id: string): [Request, { params: Promise<{ id: string }> }] {
  return [new Request(`http://localhost/api/groups/${id}`), { params: Promise.resolve({ id }) }];
}

test("POST /api/groups without a session returns 401", async () => {
  mockAuth.mockResolvedValue(null);

  const res = await POST(postRequest({ name: "Trip" }));

  expect(res.status).toBe(401);
});

test("POST /api/groups with a valid body returns 201 and includes the caller as a member", async () => {
  mockAuth.mockResolvedValue({ user: { email: "alice@x.com" } });

  const res = await POST(postRequest({ name: "Trip" }));

  expect(res.status).toBe(201);
  const body = await res.json();
  expect(body.group.name).toBe("Trip");
  expect(body.group.memberEmails).toContain("alice@x.com");
});

test("POST /api/groups with malformed JSON returns 400 instead of crashing", async () => {
  mockAuth.mockResolvedValue({ user: { email: "alice@x.com" } });

  const res = await POST(
    new Request("http://localhost/api/groups", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not json",
    }),
  );

  expect(res.status).toBe(400);
});

test("POST /api/groups with an invalid body returns 400", async () => {
  mockAuth.mockResolvedValue({ user: { email: "alice@x.com" } });

  const res = await POST(postRequest({ name: "" }));

  expect(res.status).toBe(400);
});

test("GET /api/groups only returns groups the session email belongs to", async () => {
  const groupA = await createGroup(db, { name: "A", ownerEmail: "alice@x.com" });
  await createGroup(db, { name: "B", ownerEmail: "bob@x.com" });
  mockAuth.mockResolvedValue({ user: { email: "alice@x.com" } });

  const res = await GET();

  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.groups).toHaveLength(1);
  expect(body.groups[0]._id).toBe(groupA._id.toString());
});

test("GET /api/groups/[id] for a non-member returns 403", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  mockAuth.mockResolvedValue({ user: { email: "mallory@x.com" } });

  const [req, ctx] = getGroupRequest(group._id.toString());
  const res = await GET_GROUP(req, ctx);

  expect(res.status).toBe(403);
});

test("GET /api/groups/[id] for a member returns 200 with group, expenses, settlements, balances and simplifiedDebts", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  mockAuth.mockResolvedValue({ user: { email: "alice@x.com" } });

  const [req, ctx] = getGroupRequest(group._id.toString());
  const res = await GET_GROUP(req, ctx);

  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.group._id).toBe(group._id.toString());
  expect(body.expenses).toEqual([]);
  expect(body.settlements).toEqual([]);
  expect(body.balances).toEqual({});
  expect(body.simplifiedDebts).toEqual([]);
});
