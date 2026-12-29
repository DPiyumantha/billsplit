// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
import { getDisplayNames } from "@/lib/users";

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
  await db.collection("users").deleteMany({});
});

test("returns names by lowercase email, only for the given members", async () => {
  await db.collection("users").insertMany([
    { email: "Alice@X.com", name: "Alice Perera" },
    { email: "mallory@x.com", name: "Mallory" },
  ]);

  expect(await getDisplayNames(db, ["alice@x.com", "bob@x.com"])).toEqual({
    "alice@x.com": "Alice Perera",
  });
});

test("omits members whose name is missing or blank", async () => {
  await db.collection("users").insertMany([
    { email: "alice@x.com", name: null },
    { email: "bob@x.com", name: "  " },
  ]);

  expect(await getDisplayNames(db, ["alice@x.com", "bob@x.com"])).toEqual({});
});

test("adds the email when members share a name", async () => {
  await db.collection("users").insertMany([
    { email: "sam@x.com", name: "Sam Lee" },
    { email: "sam@y.com", name: "sam lee" },
    { email: "alice@x.com", name: "Alice" },
  ]);

  expect(await getDisplayNames(db, ["sam@x.com", "sam@y.com", "alice@x.com"])).toEqual({
    "sam@x.com": "Sam Lee (sam@x.com)",
    "sam@y.com": "sam lee (sam@y.com)",
    "alice@x.com": "Alice",
  });
});
