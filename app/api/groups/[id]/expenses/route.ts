import { auth } from "@/lib/auth";
import { requireSessionEmail, assertGroupMember, UnauthorizedError, ForbiddenError } from "@/lib/auth-helpers";
import { getDb } from "@/lib/mongodb";
import { getGroupById, normalizeEmail, GroupNotFoundError } from "@/lib/groups";
import { addExpense } from "@/lib/expenses";
import { NotGroupMemberError } from "@/lib/errors";
import { SelfSettlementError } from "@/lib/settlements";
import { expenseCreateSchema } from "@/lib/validation";
import { checkRateLimit } from "@/lib/rate-limit";

const RATE_LIMIT = 30;
const RATE_LIMIT_WINDOW_MS = 60_000;

function handleError(err: unknown): Response {
  if (err instanceof UnauthorizedError) {
    return Response.json({ error: err.message }, { status: 401 });
  }
  if (err instanceof ForbiddenError) {
    return Response.json({ error: err.message }, { status: 403 });
  }
  if (err instanceof GroupNotFoundError) {
    return Response.json({ error: err.message }, { status: 404 });
  }
  if (err instanceof NotGroupMemberError) {
    return Response.json({ error: err.message }, { status: 400 });
  }
  if (err instanceof SelfSettlementError) {
    return Response.json({ error: err.message }, { status: 400 });
  }
  throw err;
}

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
      `groups:expenses:add:${normalizeEmail(email)}`,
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

    const expense = await addExpense(db, group, parsed.data, email);

    return Response.json({ expense }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
