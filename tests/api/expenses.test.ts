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
let POST: typeof import("@/app/api/groups/[id]/expenses/route").POST;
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
  ({ POST } = await import("@/app/api/groups/[id]/expenses/route"));
  ({ createGroup, addMemberByEmail } = await import("@/lib/groups"));
  db = await getDb();
}, 120_000);

afterAll(async () => {
  if (clientPromise) await (await clientPromise).close();
  await mongod?.stop();
});

beforeEach(async () => {
  await db.collection("groups").deleteMany({});
  await db.collection("expenses").deleteMany({});
  await db.collection("rate_limits").deleteMany({});
  mockAuth.mockReset();
});

function postExpenseRequest(
  groupId: string,
  body: unknown,
): [Request, { params: Promise<{ id: string }> }] {
  return [
    new Request(`http://localhost/api/groups/${groupId}/expenses`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: groupId }) },
  ];
}

test("POST /api/groups/[id]/expenses without a session returns 401", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  mockAuth.mockResolvedValue(null);

  const [req, ctx] = postExpenseRequest(group._id.toString(), {
    description: "Dinner",
    amountCents: 1000,
    splitType: "equal",
    participantEmails: ["alice@x.com"],
  });
  const res = await POST(req, ctx);

  expect(res.status).toBe(401);
});

test("POST /api/groups/[id]/expenses for a non-member caller returns 403", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  mockAuth.mockResolvedValue({ user: { email: "mallory@x.com" } });

  const [req, ctx] = postExpenseRequest(group._id.toString(), {
    description: "Dinner",
    amountCents: 1000,
    splitType: "equal",
    participantEmails: ["alice@x.com"],
  });
  const res = await POST(req, ctx);

  expect(res.status).toBe(403);
});

test("POST /api/groups/[id]/expenses with a participant not in the group returns 400", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  mockAuth.mockResolvedValue({ user: { email: "alice@x.com" } });

  const [req, ctx] = postExpenseRequest(group._id.toString(), {
    description: "Dinner",
    amountCents: 1000,
    splitType: "equal",
    participantEmails: ["alice@x.com", "mallory@x.com"],
  });
  const res = await POST(req, ctx);

  expect(res.status).toBe(400);
});

test("POST /api/groups/[id]/expenses with a custom split not summing to the total returns 400", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await addMemberByEmail(db, group._id, "bob@x.com");
  mockAuth.mockResolvedValue({ user: { email: "alice@x.com" } });

  const [req, ctx] = postExpenseRequest(group._id.toString(), {
    description: "Dinner",
    amountCents: 1000,
    splitType: "custom",
    participantEmails: ["alice@x.com", "bob@x.com"],
    customShares: { "alice@x.com": 400, "bob@x.com": 400 },
  });
  const res = await POST(req, ctx);

  expect(res.status).toBe(400);
});

test("POST /api/groups/[id]/expenses with a valid equal split returns 201 with exact-cent shares", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await addMemberByEmail(db, group._id, "bob@x.com");
  mockAuth.mockResolvedValue({ user: { email: "alice@x.com" } });

  const [req, ctx] = postExpenseRequest(group._id.toString(), {
    description: "Dinner",
    amountCents: 1001,
    splitType: "equal",
    participantEmails: ["alice@x.com", "bob@x.com"],
  });
  const res = await POST(req, ctx);

  expect(res.status).toBe(201);
  const body = await res.json();
  expect(body.expense.participantShares["alice@x.com"]).toBe(501);
  expect(body.expense.participantShares["bob@x.com"]).toBe(500);
});

test("POST /api/groups/[id]/expenses records the chosen member as payer and the caller as creator", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await addMemberByEmail(db, group._id, "bob@x.com");
  mockAuth.mockResolvedValue({ user: { email: "alice@x.com" } });

  const [req, ctx] = postExpenseRequest(group._id.toString(), {
    description: "Dinner",
    amountCents: 1000,
    paidByEmail: "Bob@X.com",
    splitType: "equal",
    participantEmails: ["alice@x.com", "bob@x.com"],
  });
  const res = await POST(req, ctx);

  expect(res.status).toBe(201);
  const { expense } = await res.json();
  expect(expense).toMatchObject({ paidByEmail: "bob@x.com", createdByEmail: "alice@x.com" });
});

test("POST /api/groups/[id]/expenses defaults the payer to the caller when none is given", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  mockAuth.mockResolvedValue({ user: { email: "alice@x.com" } });

  const [req, ctx] = postExpenseRequest(group._id.toString(), {
    description: "Dinner",
    amountCents: 1000,
    splitType: "equal",
    participantEmails: ["alice@x.com"],
  });
  const res = await POST(req, ctx);

  expect(res.status).toBe(201);
  expect((await res.json()).expense.paidByEmail).toBe("alice@x.com");
});

test("POST /api/groups/[id]/expenses with a payer not in the group returns 400 and stores nothing", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  mockAuth.mockResolvedValue({ user: { email: "alice@x.com" } });

  const [req, ctx] = postExpenseRequest(group._id.toString(), {
    description: "Dinner",
    amountCents: 1000,
    paidByEmail: "mallory@x.com",
    splitType: "equal",
    participantEmails: ["alice@x.com"],
  });
  const res = await POST(req, ctx);

  expect(res.status).toBe(400);
  expect(await db.collection("expenses").countDocuments()).toBe(0);
});

test("POST /api/groups/[id]/expenses over the rate limit returns 429", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  mockAuth.mockResolvedValue({ user: { email: "alice@x.com" } });

  let lastRes: Response | undefined;
  for (let i = 0; i < 31; i++) {
    const [req, ctx] = postExpenseRequest(group._id.toString(), {
      description: "Dinner",
      amountCents: 1000,
      splitType: "equal",
      participantEmails: ["alice@x.com"],
    });
    lastRes = await POST(req, ctx);
  }

  expect(lastRes?.status).toBe(429);
});
