import { auth } from "@/lib/auth";
import { requireSessionEmail, assertGroupMember, ForbiddenError } from "@/lib/auth-helpers";
import { getDb } from "@/lib/mongodb";
import { getGroupById, normalizeEmail } from "@/lib/groups";
import { updateExpense } from "@/lib/expenses";
import { expenseCreateSchema } from "@/lib/validation";
import { checkRateLimit } from "@/lib/rate-limit";
import { handleError } from "@/lib/api-errors";

const RATE_LIMIT = 30;
const RATE_LIMIT_WINDOW_MS = 60_000;

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string; expenseId: string }> },
): Promise<Response> {
  try {
    const session = await auth();
    const email = requireSessionEmail(session);
    const { id, expenseId } = await params;

    const db = await getDb();
    const allowed = await checkRateLimit(
      db,
      `groups:expenses:edit:${normalizeEmail(email)}`,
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
    const parsed = expenseCreateSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const expense = await updateExpense(db, group, expenseId, parsed.data);

    return Response.json({ expense }, { status: 200 });
  } catch (err) {
    return handleError(err);
  }
}
