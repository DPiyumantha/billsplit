import { UnauthorizedError, ForbiddenError } from "@/lib/auth-helpers";
import { GroupNotFoundError } from "@/lib/groups";
import { NotGroupMemberError } from "@/lib/errors";
import { CustomSplitError, ExpenseConflictError, ExpenseNotFoundError } from "@/lib/expenses";
import { SelfSettlementError } from "@/lib/settlements";

export function handleError(err: unknown): Response {
  if (err instanceof UnauthorizedError) {
    return Response.json({ error: err.message }, { status: 401 });
  }
  if (err instanceof ForbiddenError) {
    return Response.json({ error: err.message }, { status: 403 });
  }
  if (err instanceof GroupNotFoundError || err instanceof ExpenseNotFoundError) {
    return Response.json({ error: err.message }, { status: 404 });
  }
  if (err instanceof NotGroupMemberError || err instanceof CustomSplitError) {
    return Response.json({ error: err.message }, { status: 400 });
  }
  if (err instanceof ExpenseConflictError) {
    return Response.json({ error: err.message }, { status: 409 });
  }
  if (err instanceof SelfSettlementError) {
    return Response.json({ error: err.message }, { status: 400 });
  }
  if (err instanceof SyntaxError) {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  throw err;
}
