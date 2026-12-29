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

// Same pattern as lib/rate-limit.ts's ensureTtlIndex: cache the promise, but
// on rejection (transient network blip, Atlas not yet reachable, ...) reset
// the cache before rethrowing, so the *next* call gets a fresh connection
// attempt instead of replaying the same stale rejection for the rest of the
// process's life.
function cachedPromise<T>(
  read: () => Promise<T> | undefined,
  write: (promise: Promise<T> | undefined) => void,
  create: () => Promise<T>,
): Promise<T> {
  let promise = read();
  if (!promise) {
    promise = create().catch((err: unknown) => {
      write(undefined);
      throw err;
    });
    write(promise);
  }
  return promise;
}

let cachedClientPromise: Promise<MongoClient> | undefined;
let cachedDbPromise: Promise<Db> | undefined;

export function getClientPromise(): Promise<MongoClient> {
  if (process.env.NODE_ENV === "development") {
    return cachedPromise(
      () => globalForMongo._mongoClientPromise,
      (promise) => {
        globalForMongo._mongoClientPromise = promise;
      },
      createClientPromise,
    );
  }
  return cachedPromise(
    () => cachedClientPromise,
    (promise) => {
      cachedClientPromise = promise;
    },
    createClientPromise,
  );
}

export const clientPromise: Promise<MongoClient> = getClientPromise();

export function getDb(): Promise<Db> {
  const createDbPromise = () => getClientPromise().then((client) => client.db());

  if (process.env.NODE_ENV === "development") {
    return cachedPromise(
      () => globalForMongo._mongoDbPromise,
      (promise) => {
        globalForMongo._mongoDbPromise = promise;
      },
      createDbPromise,
    );
  }
  return cachedPromise(
    () => cachedDbPromise,
    (promise) => {
      cachedDbPromise = promise;
    },
    createDbPromise,
  );
}
