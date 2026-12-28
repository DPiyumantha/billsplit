import type { Db } from "mongodb";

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

export async function checkRateLimit(
  db: Db,
  key: string,
  limit: number,
  windowMs: number
): Promise<boolean> {
  const collection = db.collection<RateLimitDoc>(COLLECTION);
  ttlIndexPromise ??= collection.createIndex(
    { windowStart: 1 },
    { expireAfterSeconds: TTL_SECONDS }
  );
  await ttlIndexPromise;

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
  const result = await collection.findOneAndUpdate(
    { _id: key },
    [
      {
        $set: {
          windowStart: { $cond: [windowExpired, now, "$windowStart"] },
          count: {
            $cond: [windowExpired, 1, { $add: [{ $ifNull: ["$count", 0] }, 1] }],
          },
        },
      },
    ],
    { upsert: true, returnDocument: "after" }
  );

  return (result?.count ?? 0) <= limit;
}
