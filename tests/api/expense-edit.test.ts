// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, test, vi, type Mock } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import type { Db, MongoClient } from "mongodb";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

type MockSession = { user?: { email?: string | null } } | null;

let mongod: MongoMemoryServer;
let clientPromise: Promise<MongoClient>;
let db: Db;
let mockAuth: Mock<() => Promise<MockSession>>;
let PUT: typeof import("@/app/api/groups/[id]/expenses/[expenseId]/route").PUT;
let POST_MEMBER: typeof import("@/app/api/groups/[id]/members/route").POST;
let groupsLib: typeof import("@/lib/groups");
let expensesLib: typeof import("@/lib/expenses");

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri();
  const mongo = await import("@/lib/mongodb");
  clientPromise = mongo.clientPromise;
  ({ auth: mockAuth } = (await import("@/lib/auth")) as unknown as {
    auth: Mock<() => Promise<MockSession>>;
  });
  ({ PUT } = await import("@/app/api/groups/[id]/expenses/[expenseId]/route"));
  ({ POST: POST_MEMBER } = await import("@/app/api/groups/[id]/members/route"));
  groupsLib = await import("@/lib/groups");
  expensesLib = await import("@/lib/expenses");
  db = await mongo.getDb();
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
  mockAuth.mockResolvedValue({ user: { email: "alice@x.com" } });
});

async function setup() {
  const { _id } = await groupsLib.createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  const group = await groupsLib.addMemberByEmail(db, _id, "bob@x.com");
  const equal = await expensesLib.addExpense(
    db,
    group,
    {
      description: "Dinner",
      amountCents: 1001,
      splitType: "equal",
      participantEmails: ["alice@x.com", "bob@x.com"],
    },
    "bob@x.com",
  );
  const custom = await expensesLib.addExpense(
    db,
    group,
    {
      description: "Taxi",
      amountCents: 1000,
      splitType: "custom",
      participantEmails: ["alice@x.com", "bob@x.com"],
      customShares: { "alice@x.com": 700, "bob@x.com": 300 },
    },
    "alice@x.com",
  );
  return { group, equal, custom };
}

function put(groupId: string, expenseId: string, body: unknown) {
  return PUT(
    new Request("http://localhost/", { method: "PUT", body: JSON.stringify(body) }),
    { params: Promise.resolve({ id: groupId, expenseId }) },
  );
}

function postMember(groupId: string, body: unknown) {
  return POST_MEMBER(
    new Request("http://localhost/", { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ id: groupId }) },
  );
}

const edit = {
  description: "Late dinner",
  amountCents: 900,
  splitType: "equal",
  participantEmails: ["alice@x.com"],
};
const stored = (_id: unknown) => db.collection("expenses").findOne({ _id: _id as never });

test("PUT expense replaces details and participants but keeps creator, date and omitted payer", async () => {
  const { group, equal } = await setup();

  const res = await put(group._id.toString(), equal._id.toString(), edit);

  expect(res.status).toBe(200);
  expect(await stored(equal._id)).toEqual({
    ...equal,
    description: "Late dinner",
    amountCents: 900,
    paidByEmail: "bob@x.com",
    participantShares: { "alice@x.com": 900 },
  });
});

test("PUT expense rejects signed-out users, outsiders, bad splits and non-member participants", async () => {
  const { group, equal } = await setup();
  const ids = [group._id.toString(), equal._id.toString()] as const;

  const outsider = await put(...ids, { ...edit, participantEmails: ["mallory@x.com"] });
  expect(outsider.status).toBe(400);
  const badSplit = await put(...ids, {
    ...edit,
    splitType: "custom",
    customShares: { "alice@x.com": 1 },
  });
  expect(badSplit.status).toBe(400);
  mockAuth.mockResolvedValue({ user: { email: "mallory@x.com" } });
  expect((await put(...ids, edit)).status).toBe(403);
  mockAuth.mockResolvedValue(null);
  expect((await put(...ids, edit)).status).toBe(401);

  expect(await stored(equal._id)).toEqual(equal);
});

test("PUT expense returns 404 for an unknown id or another group's expense", async () => {
  const { equal } = await setup();
  const other = await groupsLib.createGroup(db, { name: "Other", ownerEmail: "alice@x.com" });

  expect((await put(other._id.toString(), equal._id.toString(), edit)).status).toBe(404);
  expect((await put(other._id.toString(), "nope", edit)).status).toBe(404);
  expect(await stored(equal._id)).toEqual(equal);
});

test("adding a member re-splits only the chosen equal expenses", async () => {
  const { group, equal, custom } = await setup();

  const res = await postMember(group._id.toString(), {
    email: "Carol@X.com",
    expenseIds: [equal._id.toString()],
  });

  expect(res.status).toBe(201);
  expect((await res.json()).group.memberEmails).toContain("carol@x.com");
  expect((await stored(equal._id))?.participantShares).toEqual({
    "alice@x.com": 334,
    "bob@x.com": 334,
    "carol@x.com": 333,
  });
  expect(await stored(custom._id)).toEqual(custom);
});

test("adding a member changes nothing when a chosen expense is custom-split or from another group", async () => {
  const { group, equal, custom } = await setup();
  const other = await setup();

  const withCustom = await postMember(group._id.toString(), {
    email: "carol@x.com",
    expenseIds: [equal._id.toString(), custom._id.toString()],
  });
  expect(withCustom.status).toBe(400);
  const foreign = await postMember(group._id.toString(), {
    email: "carol@x.com",
    expenseIds: [equal._id.toString(), other.equal._id.toString()],
  });
  expect(foreign.status).toBe(404);

  expect((await groupsLib.getGroupById(db, group._id))?.memberEmails).not.toContain("carol@x.com");
  expect(await stored(equal._id)).toEqual(equal);
  expect(await stored(other.equal._id)).toEqual(other.equal);
});

test("retrying an add doesn't change shares a second time", async () => {
  const { group, equal } = await setup();
  const body = { email: "carol@x.com", expenseIds: [equal._id.toString()] };

  await postMember(group._id.toString(), body);
  const first = await stored(equal._id);
  expect((await postMember(group._id.toString(), body)).status).toBe(201);
  expect(await stored(equal._id)).toEqual(first);
});
