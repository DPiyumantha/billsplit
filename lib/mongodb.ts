import { Db, MongoClient } from "mongodb";

// Cache the connection on globalThis in development so Next.js hot reloads
// don't open a new connection on every module re-evaluation.
const globalForMongo = globalThis as typeof globalThis & {
  _mongoClientPromise?: Promise<MongoClient>;
  _mongoDbPromise?: Promise<Db>;
};

function createClientPromise(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not set. Add it to .env.local (see .env.example).");
  }
  return new MongoClient(uri).connect();
}

let clientPromiseCache: Promise<MongoClient>;
let dbPromiseCache: Promise<Db>;

if (process.env.NODE_ENV === "development") {
  globalForMongo._mongoClientPromise ??= createClientPromise();
  clientPromiseCache = globalForMongo._mongoClientPromise;
  globalForMongo._mongoDbPromise ??= clientPromiseCache.then((client) => client.db());
  dbPromiseCache = globalForMongo._mongoDbPromise;
} else {
  clientPromiseCache = createClientPromise();
  // Cache the Db instance too: client.db() returns a new wrapper object on each call.
  dbPromiseCache = clientPromiseCache.then((client) => client.db());
}

export const clientPromise: Promise<MongoClient> = clientPromiseCache;

export function getDb(): Promise<Db> {
  return dbPromiseCache;
}
