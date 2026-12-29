import type { Db } from "mongodb";
import { normalizeEmail } from "@/lib/groups";

// Names come from the `users` collection Auth.js fills at sign-in. Someone
// added by email who hasn't signed in yet has no entry, so callers fall back
// to the email. Members sharing a name keep their email alongside it, so
// nobody records money against the wrong person.
export async function getDisplayNames(
  db: Db,
  memberEmails: string[],
): Promise<Record<string, string>> {
  const users = await db
    .collection<{ email: string; name?: string | null }>("users")
    .find({ email: { $in: memberEmails } })
    // Auth.js stores the email as the provider sent it; group emails are lowercase.
    .collation({ locale: "en", strength: 2 })
    .toArray();

  const names = new Map<string, string>();
  for (const user of users) {
    const name = user.name?.trim();
    if (name) names.set(normalizeEmail(user.email), name);
  }

  const counts = new Map<string, number>();
  for (const name of names.values()) {
    const key = name.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return Object.fromEntries(
    [...names].map(([email, name]) => [
      email,
      counts.get(name.toLowerCase()) === 1 ? name : `${name} (${email})`,
    ]),
  );
}
