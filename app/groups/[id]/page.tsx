import { auth } from "@/lib/auth";
import { requireSessionEmail, assertGroupMember, ForbiddenError } from "@/lib/auth-helpers";
import { getDb } from "@/lib/mongodb";
import { getGroupById } from "@/lib/groups";
import { listExpensesForGroup } from "@/lib/expenses";
import { listSettlementsForGroup } from "@/lib/settlements";
import { calculateNetBalances, simplifyDebts } from "@/lib/balances";
import MembersPanel from "@/app/groups/[id]/MembersPanel";
import AddExpenseForm from "@/app/groups/[id]/AddExpenseForm";
import BalancesPanel from "@/app/groups/[id]/BalancesPanel";
import SettleUpForm from "@/app/groups/[id]/SettleUpForm";

export default async function GroupDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const session = await auth();
  const email = requireSessionEmail(session);

  const db = await getDb();
  const group = await getGroupById(db, id);
  assertGroupMember(group, email);
  if (!group) {
    throw new ForbiddenError();
  }

  const expenses = await listExpensesForGroup(db, id);
  const settlements = await listSettlementsForGroup(db, id);

  const netBalances = calculateNetBalances(
    expenses.map((expense) => ({
      paidByEmail: expense.paidByEmail,
      amountCents: expense.amountCents,
      participantShares: expense.participantShares,
    })),
    settlements.map((settlement) => ({
      fromEmail: settlement.fromEmail,
      toEmail: settlement.toEmail,
      amountCents: settlement.amountCents,
    })),
  );
  const simplifiedDebts = simplifyDebts(netBalances);

  return (
    <div>
      <h1>{group.name}</h1>
      <MembersPanel groupId={id} memberEmails={group.memberEmails} />
      <AddExpenseForm groupId={id} memberEmails={group.memberEmails} />
      <BalancesPanel simplifiedDebts={simplifiedDebts} />
      <SettleUpForm groupId={id} memberEmails={group.memberEmails} />
    </div>
  );
}
