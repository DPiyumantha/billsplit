import { auth } from "@/lib/auth";
import { requireSessionEmail, assertGroupMember, ForbiddenError } from "@/lib/auth-helpers";
import { getDb } from "@/lib/mongodb";
import { getGroupById, normalizeEmail } from "@/lib/groups";
import { addMemberToExpenses } from "@/lib/expenses";
import { memberAddSchema } from "@/lib/validation";
import { checkRateLimit } from "@/lib/rate-limit";
import { handleError } from "@/lib/api-errors";

const RATE_LIMIT = 30;
const RATE_LIMIT_WINDOW_MS = 60_000;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const session = await auth();
    const email = requireSessionEmail(session);
    const { id } = await params;

    const db = await getDb();
    const allowed = await checkRateLimit(
      db,
      `groups:members:add:${normalizeEmail(email)}`,
      RATE_LIMIT,
      RATE_LIMIT_WINDOW_MS,
    );
    if (!allowed) {
      return Response.json({ error: "Too many requests" }, { status: 429 });
    }

    const group = await getGroupById(db, id);
    assertGroupMember(group, email);
    if (!group) {
      throw new ForbiddenError();
    }

    const body = await request.json();
    const parsed = memberAddSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const updatedGroup = await addMemberToExpenses(
      db,
      group,
      parsed.data.email,
      parsed.data.expenseIds,
    );

    return Response.json({ group: updatedGroup }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
