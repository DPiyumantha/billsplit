// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import type { Db, MongoClient } from "mongodb";

let mongod: MongoMemoryServer;
let clientPromise: Promise<MongoClient>;
let getDb: () => Promise<Db>;
let createGroup: typeof import("@/lib/groups").createGroup;
let addExpense: typeof import("@/lib/expenses").addExpense;
let listExpensesForGroup: typeof import("@/lib/expenses").listExpensesForGroup;
let NotGroupMemberError: typeof import("@/lib/expenses").NotGroupMemberError;
let InvalidSplitError: typeof import("@/lib/expenses").InvalidSplitError;

let db: Db;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri();
  // Import after MONGODB_URI is set: lib/mongodb reads it when it is loaded.
  ({ getDb, clientPromise } = await import("@/lib/mongodb"));
  ({ createGroup } = await import("@/lib/groups"));
  ({ addExpense, listExpensesForGroup, NotGroupMemberError, InvalidSplitError } = await import(
    "@/lib/expenses"
  ));
  db = await getDb();
}, 120_000);

afterAll(async () => {
  if (clientPromise) await (await clientPromise).close();
  await mongod?.stop();
});

beforeEach(async () => {
  await db.collection("groups").deleteMany({});
  await db.collection("expenses").deleteMany({});
});

test("equal split of 1000 cents among 3 participants produces exact 334/333/333 shares in array order", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await db.collection("groups").updateOne(
    { _id: group._id },
    { $set: { memberEmails: ["alice@x.com", "bob@x.com", "carol@x.com"] } },
  );
  const refreshedGroup = { ...group, memberEmails: ["alice@x.com", "bob@x.com", "carol@x.com"] };

  const expense = await addExpense(
    db,
    refreshedGroup,
    {
      description: "Dinner",
      amountCents: 1000,
      splitType: "equal",
      participantEmails: ["alice@x.com", "bob@x.com", "carol@x.com"],
    },
    "alice@x.com",
  );

  expect(expense.participantShares).toEqual({
    "alice@x.com": 334,
    "bob@x.com": 333,
    "carol@x.com": 333,
  });
  const sum = Object.values(expense.participantShares).reduce((a, b) => a + b, 0);
  expect(sum).toBe(1000);
});

test("addExpense throws NotGroupMemberError if a participantEmails entry isn't in group.memberEmails", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });

  await expect(
    addExpense(
      db,
      group,
      {
        description: "Dinner",
        amountCents: 1000,
        splitType: "equal",
        participantEmails: ["alice@x.com", "notamember@x.com"],
      },
      "alice@x.com",
    ),
  ).rejects.toThrow(NotGroupMemberError);
});

test("custom split stores customShares verbatim as participantShares", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await db.collection("groups").updateOne(
    { _id: group._id },
    { $set: { memberEmails: ["alice@x.com", "bob@x.com"] } },
  );
  const refreshedGroup = { ...group, memberEmails: ["alice@x.com", "bob@x.com"] };

  const expense = await addExpense(
    db,
    refreshedGroup,
    {
      description: "Groceries",
      amountCents: 1000,
      splitType: "custom",
      participantEmails: ["alice@x.com", "bob@x.com"],
      customShares: { "alice@x.com": 700, "bob@x.com": 300 },
    },
    "alice@x.com",
  );

  expect(expense.participantShares).toEqual({ "alice@x.com": 700, "bob@x.com": 300 });
});

test("custom split throws NotGroupMemberError if a customShares key isn't in group.memberEmails", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await db.collection("groups").updateOne(
    { _id: group._id },
    { $set: { memberEmails: ["alice@x.com", "bob@x.com"] } },
  );
  const refreshedGroup = { ...group, memberEmails: ["alice@x.com", "bob@x.com"] };

  await expect(
    addExpense(
      db,
      refreshedGroup,
      {
        description: "Groceries",
        amountCents: 1000,
        splitType: "custom",
        participantEmails: ["alice@x.com", "bob@x.com"],
        customShares: { "alice@x.com": 700, "intruder@x.com": 300 },
      },
      "alice@x.com",
    ),
  ).rejects.toThrow(NotGroupMemberError);
});

test("addExpense normalizes paidByEmail and participantShares keys to lowercase for an equal split", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await db.collection("groups").updateOne(
    { _id: group._id },
    { $set: { memberEmails: ["alice@x.com", "bob@x.com"] } },
  );
  const refreshedGroup = { ...group, memberEmails: ["alice@x.com", "bob@x.com"] };

  const expense = await addExpense(
    db,
    refreshedGroup,
    {
      description: "Dinner",
      amountCents: 1000,
      splitType: "equal",
      participantEmails: ["Alice@X.com", "Bob@X.com"],
    },
    "Alice@X.com",
  );

  expect(expense.paidByEmail).toBe("alice@x.com");
  expect(expense.participantShares).toEqual({ "alice@x.com": 500, "bob@x.com": 500 });

  const stored = await db.collection("expenses").findOne({ _id: expense._id });
  expect(stored).toMatchObject({
    paidByEmail: "alice@x.com",
    participantShares: { "alice@x.com": 500, "bob@x.com": 500 },
  });
});

test("addExpense normalizes paidByEmail and customShares keys to lowercase for a custom split", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await db.collection("groups").updateOne(
    { _id: group._id },
    { $set: { memberEmails: ["alice@x.com", "bob@x.com"] } },
  );
  const refreshedGroup = { ...group, memberEmails: ["alice@x.com", "bob@x.com"] };

  const expense = await addExpense(
    db,
    refreshedGroup,
    {
      description: "Groceries",
      amountCents: 1000,
      splitType: "custom",
      participantEmails: ["Alice@X.com", "Bob@X.com"],
      customShares: { "Alice@X.com": 700, "Bob@X.com": 300 },
    },
    "Alice@X.com",
  );

  expect(expense.paidByEmail).toBe("alice@x.com");
  expect(expense.participantShares).toEqual({ "alice@x.com": 700, "bob@x.com": 300 });
});

test("equal split with a duplicate participant email dedupes before dividing, so the full amount is still accounted for", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await db.collection("groups").updateOne(
    { _id: group._id },
    { $set: { memberEmails: ["alice@x.com", "bob@x.com"] } },
  );
  const refreshedGroup = { ...group, memberEmails: ["alice@x.com", "bob@x.com"] };

  const expense = await addExpense(
    db,
    refreshedGroup,
    {
      description: "Dinner",
      amountCents: 1000,
      splitType: "equal",
      participantEmails: ["bob@x.com", "bob@x.com"],
    },
    "alice@x.com",
  );

  expect(expense.participantShares).toEqual({ "bob@x.com": 1000 });
  const sum = Object.values(expense.participantShares).reduce((a, b) => a + b, 0);
  expect(sum).toBe(1000);
});

test("custom split with keys differing only in case adds the colliding shares instead of overwriting", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await db.collection("groups").updateOne(
    { _id: group._id },
    { $set: { memberEmails: ["alice@x.com", "bob@x.com"] } },
  );
  const refreshedGroup = { ...group, memberEmails: ["alice@x.com", "bob@x.com"] };

  const expense = await addExpense(
    db,
    refreshedGroup,
    {
      description: "Groceries",
      amountCents: 1000,
      splitType: "custom",
      participantEmails: ["alice@x.com", "bob@x.com"],
      customShares: { "bob@x.com": 500, "Bob@X.com": 500 },
    },
    "alice@x.com",
  );

  expect(expense.participantShares).toEqual({ "bob@x.com": 1000 });
  const sum = Object.values(expense.participantShares).reduce((a, b) => a + b, 0);
  expect(sum).toBe(1000);
});

test("addExpense throws InvalidSplitError if participantShares would not sum to amountCents", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await db.collection("groups").updateOne(
    { _id: group._id },
    { $set: { memberEmails: ["alice@x.com", "bob@x.com"] } },
  );
  const refreshedGroup = { ...group, memberEmails: ["alice@x.com", "bob@x.com"] };

  // Bypasses the Zod schema's own sum check by constructing the input
  // directly, to exercise addExpense's own defensive runtime assertion.
  await expect(
    addExpense(
      db,
      refreshedGroup,
      {
        description: "Groceries",
        amountCents: 1000,
        splitType: "custom",
        participantEmails: ["alice@x.com", "bob@x.com"],
        customShares: { "alice@x.com": 400, "bob@x.com": 400 },
      },
      "alice@x.com",
    ),
  ).rejects.toThrow(InvalidSplitError);
});

test("listExpensesForGroup returns only that group's expenses, newest first", async () => {
  const groupA = await createGroup(db, { name: "A", ownerEmail: "alice@x.com" });
  await db.collection("groups").updateOne(
    { _id: groupA._id },
    { $set: { memberEmails: ["alice@x.com", "bob@x.com"] } },
  );
  const refreshedA = { ...groupA, memberEmails: ["alice@x.com", "bob@x.com"] };

  const groupB = await createGroup(db, { name: "B", ownerEmail: "carol@x.com" });

  const expenseInB = await addExpense(
    db,
    groupB,
    {
      description: "Other group expense",
      amountCents: 500,
      splitType: "equal",
      participantEmails: ["carol@x.com"],
    },
    "carol@x.com",
  );

  const first = await addExpense(
    db,
    refreshedA,
    {
      description: "First",
      amountCents: 100,
      splitType: "equal",
      participantEmails: ["alice@x.com"],
    },
    "alice@x.com",
  );
  await db
    .collection("expenses")
    .updateOne({ _id: first._id }, { $set: { createdAt: new Date("2026-01-01T00:00:00Z") } });

  const second = await addExpense(
    db,
    refreshedA,
    {
      description: "Second",
      amountCents: 200,
      splitType: "equal",
      participantEmails: ["bob@x.com"],
    },
    "bob@x.com",
  );
  await db
    .collection("expenses")
    .updateOne({ _id: second._id }, { $set: { createdAt: new Date("2026-01-02T00:00:00Z") } });

  const results = await listExpensesForGroup(db, refreshedA._id);

  expect(results.map((expense) => expense.description)).toEqual(["Second", "First"]);
  expect(results.every((expense) => expense.groupId.toString() === refreshedA._id.toString())).toBe(
    true,
  );
  expect(results.some((expense) => expense._id.toString() === expenseInB._id.toString())).toBe(
    false,
  );
});
