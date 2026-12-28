// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import type { Db, MongoClient } from "mongodb";

let mongod: MongoMemoryServer;
let clientPromise: Promise<MongoClient>;
let getDb: () => Promise<Db>;
let createGroup: typeof import("@/lib/groups").createGroup;
let addSettlement: typeof import("@/lib/settlements").addSettlement;
let listSettlementsForGroup: typeof import("@/lib/settlements").listSettlementsForGroup;
let NotGroupMemberError: typeof import("@/lib/settlements").NotGroupMemberError;
let SelfSettlementError: typeof import("@/lib/settlements").SelfSettlementError;

let db: Db;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri();
  // Import after MONGODB_URI is set: lib/mongodb reads it when it is loaded.
  ({ getDb, clientPromise } = await import("@/lib/mongodb"));
  ({ createGroup } = await import("@/lib/groups"));
  ({ addSettlement, listSettlementsForGroup, NotGroupMemberError, SelfSettlementError } =
    await import("@/lib/settlements"));
  db = await getDb();
}, 120_000);

afterAll(async () => {
  if (clientPromise) await (await clientPromise).close();
  await mongod?.stop();
});

beforeEach(async () => {
  await db.collection("groups").deleteMany({});
  await db.collection("settlements").deleteMany({});
});

test("addSettlement throws NotGroupMemberError if fromEmail is not a group member", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await db
    .collection("groups")
    .updateOne({ _id: group._id }, { $set: { memberEmails: ["alice@x.com", "bob@x.com"] } });
  const refreshedGroup = { ...group, memberEmails: ["alice@x.com", "bob@x.com"] };

  await expect(
    addSettlement(
      db,
      refreshedGroup,
      { fromEmail: "intruder@x.com", toEmail: "bob@x.com", amountCents: 500 },
      "alice@x.com",
    ),
  ).rejects.toThrow(NotGroupMemberError);
});

test("addSettlement throws NotGroupMemberError if toEmail is not a group member", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await db
    .collection("groups")
    .updateOne({ _id: group._id }, { $set: { memberEmails: ["alice@x.com", "bob@x.com"] } });
  const refreshedGroup = { ...group, memberEmails: ["alice@x.com", "bob@x.com"] };

  await expect(
    addSettlement(
      db,
      refreshedGroup,
      { fromEmail: "alice@x.com", toEmail: "intruder@x.com", amountCents: 500 },
      "alice@x.com",
    ),
  ).rejects.toThrow(NotGroupMemberError);
});

test("addSettlement throws SelfSettlementError if fromEmail === toEmail", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });

  await expect(
    addSettlement(
      db,
      group,
      { fromEmail: "alice@x.com", toEmail: "alice@x.com", amountCents: 500 },
      "alice@x.com",
    ),
  ).rejects.toThrow(SelfSettlementError);
});

test("addSettlement throws SelfSettlementError if fromEmail and toEmail match case-insensitively", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await db
    .collection("groups")
    .updateOne({ _id: group._id }, { $set: { memberEmails: ["alice@x.com", "Alice@X.com"] } });
  const refreshedGroup = { ...group, memberEmails: ["alice@x.com", "Alice@X.com"] };

  await expect(
    addSettlement(
      db,
      refreshedGroup,
      { fromEmail: "Alice@X.com", toEmail: "alice@x.com", amountCents: 500 },
      "alice@x.com",
    ),
  ).rejects.toThrow(SelfSettlementError);
});

test("valid settlement persists correctly", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await db
    .collection("groups")
    .updateOne({ _id: group._id }, { $set: { memberEmails: ["alice@x.com", "bob@x.com"] } });
  const refreshedGroup = { ...group, memberEmails: ["alice@x.com", "bob@x.com"] };

  const settlement = await addSettlement(
    db,
    refreshedGroup,
    { fromEmail: "bob@x.com", toEmail: "alice@x.com", amountCents: 1500 },
    "alice@x.com",
  );

  expect(settlement._id).toBeDefined();
  expect(settlement.groupId.toString()).toBe(refreshedGroup._id.toString());
  expect(settlement.fromEmail).toBe("bob@x.com");
  expect(settlement.toEmail).toBe("alice@x.com");
  expect(settlement.amountCents).toBe(1500);
  expect(settlement.createdByEmail).toBe("alice@x.com");
  expect(settlement.createdAt).toBeInstanceOf(Date);

  const stored = await db.collection("settlements").findOne({ _id: settlement._id });
  expect(stored).toMatchObject({
    groupId: refreshedGroup._id,
    fromEmail: "bob@x.com",
    toEmail: "alice@x.com",
    amountCents: 1500,
    createdByEmail: "alice@x.com",
  });
});

test("addSettlement normalizes fromEmail and toEmail to lowercase before storing", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });
  await db
    .collection("groups")
    .updateOne({ _id: group._id }, { $set: { memberEmails: ["alice@x.com", "bob@x.com"] } });
  const refreshedGroup = { ...group, memberEmails: ["alice@x.com", "bob@x.com"] };

  const settlement = await addSettlement(
    db,
    refreshedGroup,
    { fromEmail: "Bob@X.com", toEmail: "Alice@X.com", amountCents: 1500 },
    "alice@x.com",
  );

  expect(settlement.fromEmail).toBe("bob@x.com");
  expect(settlement.toEmail).toBe("alice@x.com");

  const stored = await db.collection("settlements").findOne({ _id: settlement._id });
  expect(stored).toMatchObject({ fromEmail: "bob@x.com", toEmail: "alice@x.com" });
});

test("listSettlementsForGroup returns only that group's settlements, newest first", async () => {
  const groupA = await createGroup(db, { name: "A", ownerEmail: "alice@x.com" });
  await db
    .collection("groups")
    .updateOne({ _id: groupA._id }, { $set: { memberEmails: ["alice@x.com", "bob@x.com"] } });
  const refreshedA = { ...groupA, memberEmails: ["alice@x.com", "bob@x.com"] };

  const groupB = await createGroup(db, { name: "B", ownerEmail: "carol@x.com" });
  await db
    .collection("groups")
    .updateOne({ _id: groupB._id }, { $set: { memberEmails: ["carol@x.com", "dave@x.com"] } });
  const refreshedB = { ...groupB, memberEmails: ["carol@x.com", "dave@x.com"] };

  const settlementInB = await addSettlement(
    db,
    refreshedB,
    { fromEmail: "dave@x.com", toEmail: "carol@x.com", amountCents: 500 },
    "carol@x.com",
  );

  const first = await addSettlement(
    db,
    refreshedA,
    { fromEmail: "bob@x.com", toEmail: "alice@x.com", amountCents: 100 },
    "alice@x.com",
  );
  await db
    .collection("settlements")
    .updateOne({ _id: first._id }, { $set: { createdAt: new Date("2026-01-01T00:00:00Z") } });

  const second = await addSettlement(
    db,
    refreshedA,
    { fromEmail: "alice@x.com", toEmail: "bob@x.com", amountCents: 200 },
    "bob@x.com",
  );
  await db
    .collection("settlements")
    .updateOne({ _id: second._id }, { $set: { createdAt: new Date("2026-01-02T00:00:00Z") } });

  const results = await listSettlementsForGroup(db, refreshedA._id);

  expect(results.map((settlement) => settlement._id.toString())).toEqual([
    second._id.toString(),
    first._id.toString(),
  ]);
  expect(
    results.every((settlement) => settlement.groupId.toString() === refreshedA._id.toString()),
  ).toBe(true);
  expect(
    results.some((settlement) => settlement._id.toString() === settlementInB._id.toString()),
  ).toBe(false);
});
