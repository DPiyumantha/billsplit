// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import type { Db, MongoClient } from "mongodb";

let mongod: MongoMemoryServer;
let clientPromise: Promise<MongoClient>;
let getDb: () => Promise<Db>;
let createGroup: typeof import("@/lib/groups").createGroup;
let getGroupsForEmail: typeof import("@/lib/groups").getGroupsForEmail;
let getGroupById: typeof import("@/lib/groups").getGroupById;
let addMemberByEmail: typeof import("@/lib/groups").addMemberByEmail;
let isMember: typeof import("@/lib/groups").isMember;
let GroupNotFoundError: typeof import("@/lib/groups").GroupNotFoundError;

let db: Db;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri();
  // Import after MONGODB_URI is set: lib/mongodb reads it when it is loaded.
  ({ getDb, clientPromise } = await import("@/lib/mongodb"));
  ({ createGroup, getGroupsForEmail, getGroupById, addMemberByEmail, isMember, GroupNotFoundError } =
    await import("@/lib/groups"));
  db = await getDb();
}, 120_000);

afterAll(async () => {
  if (clientPromise) await (await clientPromise).close();
  await mongod?.stop();
});

beforeEach(async () => {
  await db.collection("groups").deleteMany({});
});

test("createGroup includes the owner's email in memberEmails", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "owner@x.com" });
  expect(group.memberEmails).toContain("owner@x.com");
  expect(group.ownerEmail).toBe("owner@x.com");
  expect(group.name).toBe("Trip");
  expect(group.createdAt).toBeInstanceOf(Date);
});

test("addMemberByEmail with an already-present email leaves memberEmails unchanged and doesn't throw", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "owner@x.com" });
  await addMemberByEmail(db, group._id, "friend@x.com");

  const updated = await addMemberByEmail(db, group._id, "friend@x.com");

  expect(updated.memberEmails.filter((email) => email === "friend@x.com")).toHaveLength(1);
  expect(updated.memberEmails.sort()).toEqual(["friend@x.com", "owner@x.com"].sort());
});

test("getGroupsForEmail only returns groups where the email is a member", async () => {
  const groupA = await createGroup(db, { name: "A", ownerEmail: "alice@x.com" });
  await createGroup(db, { name: "B", ownerEmail: "bob@x.com" });

  const groups = await getGroupsForEmail(db, "alice@x.com");

  expect(groups).toHaveLength(1);
  expect(groups[0]._id.toString()).toBe(groupA._id.toString());
});

test("isMember is case-insensitive", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });

  expect(isMember(group, "Alice@X.com")).toBe(true);
  expect(isMember(group, "nobody@x.com")).toBe(false);
});

test("getGroupById returns the group, or null when not found", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "alice@x.com" });

  const found = await getGroupById(db, group._id);
  const foundByString = await getGroupById(db, group._id.toString());
  const notFound = await getGroupById(db, "000000000000000000000000");

  expect(found?._id.toString()).toBe(group._id.toString());
  expect(foundByString?._id.toString()).toBe(group._id.toString());
  expect(notFound).toBeNull();
});

test("createGroup and addMemberByEmail normalize email case to lowercase", async () => {
  const group = await createGroup(db, { name: "Trip", ownerEmail: "Owner@X.com" });
  expect(group.ownerEmail).toBe("owner@x.com");
  expect(group.memberEmails).toEqual(["owner@x.com"]);

  const updated = await addMemberByEmail(db, group._id, "Friend@X.com");
  expect(updated.memberEmails).toContain("friend@x.com");
});

test("addMemberByEmail throws GroupNotFoundError for a well-formed but absent group id", async () => {
  await expect(
    addMemberByEmail(db, "000000000000000000000000", "friend@x.com"),
  ).rejects.toThrow(GroupNotFoundError);
});

test("getGroupById returns null for a malformed id string", async () => {
  await expect(getGroupById(db, "not-a-valid-id")).resolves.toBeNull();
});

test("addMemberByEmail throws GroupNotFoundError for a malformed id string", async () => {
  await expect(addMemberByEmail(db, "not-a-valid-id", "friend@x.com")).rejects.toThrow(
    GroupNotFoundError,
  );
});
