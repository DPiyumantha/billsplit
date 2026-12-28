import { MongoServerError, type Collection, type Db, type Document } from "mongodb";

const COLLECTION = "rate_limits";
// Generous upper bound on any realistic rate-limit window, so Mongo's TTL
// background task reaps stale documents without racing active windows.
const TTL_SECONDS = 60 * 60 * 24;

interface RateLimitDoc {
  _id: string;
  windowStart: Date;
  count: number;
}

// Every mutating API route calls checkRateLimit, so the index must only be
// created once per process, not on every request — cached by promise to
// also dedupe concurrent callers racing on process start.
let ttlIndexPromise: Promise<unknown> | undefined;

function ensureTtlIndex(collection: Collection<RateLimitDoc>): Promise<unknown> {
  // On rejection (transient Mongo blip, pool exhaustion, ...), clear the
  // cache so the *next* call retries instead of every future call for the
  // rest of the process's lifetime re-throwing this same stale rejection.
  ttlIndexPromise ??= collection
    .createIndex({ windowStart: 1 }, { expireAfterSeconds: TTL_SECONDS })
    .catch((err: unknown) => {
      ttlIndexPromise = undefined;
      throw err;
    });
  return ttlIndexPromise;
}

export async function checkRateLimit(
  db: Db,
  key: string,
  limit: number,
  windowMs: number
): Promise<boolean> {
  const collection = db.collection<RateLimitDoc>(COLLECTION);
  await ensureTtlIndex(collection);

  const now = new Date();

  // A missing `windowStart` (brand-new document) isn't `null` to aggregation
  // `$eq` — `$ifNull` normalizes both "missing" and "null" to `null` first.
  const windowExpired = {
    $or: [
      { $eq: [{ $ifNull: ["$windowStart", null] }, null] },
      { $gt: [{ $subtract: [now, "$windowStart"] }, windowMs] },
    ],
  };

  // Single atomic aggregation-pipeline update: whether this call resets the
  // window or increments it is decided inside Mongo itself, so concurrent
  // requests for the same key can't race a read-then-write.
  const pipeline: Document[] = [
    {
      $set: {
        windowStart: { $cond: [windowExpired, now, "$windowStart"] },
        count: {
          $cond: [windowExpired, 1, { $add: [{ $ifNull: ["$count", 0] }, 1] }],
        },
      },
    },
  ];

  let result;
  try {
    result = await collection.findOneAndUpdate(
      { _id: key },
      pipeline,
      { upsert: true, returnDocument: "after" }
    );
  } catch (err) {
    // The upsert's increment-vs-reset decision is atomic per document, but
    // when no document yet exists for `key`, two truly concurrent
    // first-contact requests can both find "no match" and race to insert
    // it — the loser gets a duplicate-key error on the unique `_id` index
    // even though it isn't a real logic bug. Retrying finds the winner's
    // just-inserted document and takes the increment path normally.
    if (err instanceof MongoServerError && err.code === 11000) {
      result = await collection.findOneAndUpdate(
        { _id: key },
        pipeline,
        { upsert: true, returnDocument: "after" }
      );
    } else {
      throw err;
    }
  }

  return (result?.count ?? 0) <= limit;
}
