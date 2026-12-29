// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, test, vi, type Mock } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import type { Db, MongoClient } from "mongodb";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

type MockSession = { user?: { email?: string | null } } | null;

let mongod: MongoMemoryServer;
let clientPromise: Promise<MongoClient>;
let getDb: () => Promise<Db>;
let mockAuth: Mock<() => Promise<MockSession>>;
let POST: typeof import("@/app/api/groups/[id]/settlements/route").POST;
let createGroup: typeof import("@/lib/groups").createGroup;
let addMemberByEmail: typeof import("@/lib/groups").addMemberByEmail;

let db: Db;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri();
  ({ getDb, clientPromise } = await import("@/lib/mongodb"));
  ({ auth: mockAuth } = (await import("@/lib/auth")) as unknown as {
    auth: Mock<() => Promise<MockSession>>;
  });
  ({ POST } = await import("@/app/api/groups/[id]/settlements/route"));
  ({ createGroup, addMemberByEmail } = await import("@/lib/groups"));
  db = await getDb();
}, 120_000);

afterAll(async () => {
  if (clientPromise) await (await clientPromise).close();
  await mongod?.stop();
});

beforeEach(async () => {
  await db.collection("groups").deleteMany({});
  await db.collection("settlements").deleteMany({});
  await db.collection("rate_limits").deleteMany({});
  mockAuth.mockReset();
});

function postSettlementRequest(
  groupId: string,
  body: unknown,
): [Request, { params: Promise<{ id: string }> }] {
  return [
    new Request(`http://localhost/api/groups/${groupId}/settlements`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: groupId }) },
  ];
}

test("POST /api/groups/[id]/settlements without a session returns 401", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  mockAuth.mockResolvedValue(null);

  const [req, ctx] = postSettlementRequest(group._id.toString(), {
    fromEmail: "alice@x.com",
    toEmail: "bob@x.com",
    amountCents: 500,
  });
  const res = await POST(req, ctx);

  expect(res.status).toBe(401);
});

test("POST /api/groups/[id]/settlements for a non-member caller returns 403", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  mockAuth.mockResolvedValue({ user: { email: "mallory@x.com" } });

  const [req, ctx] = postSettlementRequest(group._id.toString(), {
    fromEmail: "alice@x.com",
    toEmail: "bob@x.com",
    amountCents: 500,
  });
  const res = await POST(req, ctx);

  expect(res.status).toBe(403);
});

test("POST /api/groups/[id]/settlements with a non-member fromEmail returns 400", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await addMemberByEmail(db, group._id, "bob@x.com");
  mockAuth.mockResolvedValue({ user: { email: "alice@x.com" } });

  const [req, ctx] = postSettlementRequest(group._id.toString(), {
    fromEmail: "mallory@x.com",
    toEmail: "bob@x.com",
    amountCents: 500,
  });
  const res = await POST(req, ctx);

  expect(res.status).toBe(400);
});

test("POST /api/groups/[id]/settlements with a non-member toEmail returns 400", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  mockAuth.mockResolvedValue({ user: { email: "alice@x.com" } });

  const [req, ctx] = postSettlementRequest(group._id.toString(), {
    fromEmail: "alice@x.com",
    toEmail: "mallory@x.com",
    amountCents: 500,
  });
  const res = await POST(req, ctx);

  expect(res.status).toBe(400);
});

test("POST /api/groups/[id]/settlements with fromEmail equal to toEmail returns 400", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  mockAuth.mockResolvedValue({ user: { email: "alice@x.com" } });

  const [req, ctx] = postSettlementRequest(group._id.toString(), {
    fromEmail: "alice@x.com",
    toEmail: "alice@x.com",
    amountCents: 500,
  });
  const res = await POST(req, ctx);

  expect(res.status).toBe(400);
});

test("POST /api/groups/[id]/settlements with a valid body returns 201", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await addMemberByEmail(db, group._id, "bob@x.com");
  mockAuth.mockResolvedValue({ user: { email: "alice@x.com" } });

  const [req, ctx] = postSettlementRequest(group._id.toString(), {
    fromEmail: "alice@x.com",
    toEmail: "bob@x.com",
    amountCents: 500,
  });
  const res = await POST(req, ctx);

  expect(res.status).toBe(201);
  const body = await res.json();
  expect(body.settlement.fromEmail).toBe("alice@x.com");
  expect(body.settlement.toEmail).toBe("bob@x.com");
  expect(body.settlement.amountCents).toBe(500);
});

test("POST /api/groups/[id]/settlements over the rate limit returns 429", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await addMemberByEmail(db, group._id, "bob@x.com");
  mockAuth.mockResolvedValue({ user: { email: "alice@x.com" } });

  let lastRes: Response | undefined;
  for (let i = 0; i < 31; i++) {
    const [req, ctx] = postSettlementRequest(group._id.toString(), {
      fromEmail: "alice@x.com",
      toEmail: "bob@x.com",
      amountCents: 500,
    });
    lastRes = await POST(req, ctx);
  }

  expect(lastRes?.status).toBe(429);
});
