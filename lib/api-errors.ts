import { UnauthorizedError, ForbiddenError } from "@/lib/auth-helpers";
import { GroupNotFoundError } from "@/lib/groups";
import { NotGroupMemberError } from "@/lib/errors";
import { SelfSettlementError } from "@/lib/settlements";

export function handleError(err: unknown): Response {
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
  if (err instanceof SyntaxError) {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  throw err;
}
