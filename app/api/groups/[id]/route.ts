import { auth } from "@/lib/auth";
import { requireSessionEmail, assertGroupMember, ForbiddenError } from "@/lib/auth-helpers";
import { getDb } from "@/lib/mongodb";
import { getGroupById } from "@/lib/groups";
import { listExpensesForGroup } from "@/lib/expenses";
import { listSettlementsForGroup } from "@/lib/settlements";
import { calculateNetBalances, simplifyDebts } from "@/lib/balances";
import { handleError } from "@/lib/api-errors";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const session = await auth();
    const email = requireSessionEmail(session);
    const { id } = await params;

    const db = await getDb();
    const group = await getGroupById(db, id);
    assertGroupMember(group, email);
    if (!group) {
      throw new ForbiddenError();
    }

    const [expenses, settlements] = await Promise.all([
      listExpensesForGroup(db, group._id),
      listSettlementsForGroup(db, group._id),
    ]);

    const balances = calculateNetBalances(expenses, settlements);
    const simplifiedDebts = simplifyDebts(balances);

    return Response.json({ group, expenses, settlements, balances, simplifiedDebts }, { status: 200 });
  } catch (err) {
    return handleError(err);
  }
}
