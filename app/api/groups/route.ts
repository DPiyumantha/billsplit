import { auth } from "@/lib/auth";
import { requireSessionEmail } from "@/lib/auth-helpers";
import { getDb } from "@/lib/mongodb";
import { createGroup, getGroupsForEmail, normalizeEmail } from "@/lib/groups";
import { groupCreateSchema } from "@/lib/validation";
import { checkRateLimit } from "@/lib/rate-limit";
import { handleError } from "@/lib/api-errors";

const RATE_LIMIT = 30;
const RATE_LIMIT_WINDOW_MS = 60_000;

export async function GET(): Promise<Response> {
  try {
    const session = await auth();
    const email = requireSessionEmail(session);

    const db = await getDb();
    const groups = await getGroupsForEmail(db, email);

    return Response.json({ groups }, { status: 200 });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await auth();
    const email = requireSessionEmail(session);

    const db = await getDb();
    const allowed = await checkRateLimit(
      db,
      `groups:create:${normalizeEmail(email)}`,
      RATE_LIMIT,
      RATE_LIMIT_WINDOW_MS,
    );
    if (!allowed) {
      return Response.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json();
    const parsed = groupCreateSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const group = await createGroup(db, { name: parsed.data.name, ownerEmail: email });

    return Response.json({ group }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
