import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { requireSessionEmail, assertGroupMember, ForbiddenError } from "@/lib/auth-helpers";
import { getDb } from "@/lib/mongodb";
import { getGroupById } from "@/lib/groups";
import { listExpensesForGroup, type ExpenseDoc } from "@/lib/expenses";
import { listSettlementsForGroup, type SettlementDoc } from "@/lib/settlements";
import { calculateNetBalances, simplifyDebts } from "@/lib/balances";
import MembersPanel from "@/app/groups/[id]/MembersPanel";
import AddExpenseForm from "@/app/groups/[id]/AddExpenseForm";
import BalancesPanel from "@/app/groups/[id]/BalancesPanel";
import SettleUpForm from "@/app/groups/[id]/SettleUpForm";

function formatDollars(amountCents: number): string {
  return `$${(amountCents / 100).toFixed(2)}`;
}

function ExpensesList({ expenses }: { expenses: ExpenseDoc[] }) {
  if (expenses.length === 0) {
    return <p className="text-sm text-gray-600">No expenses yet.</p>;
  }
  return (
    <ul className="space-y-1">
      {expenses.map((expense) => (
        <li key={expense._id.toString()}>
          {`${expense.description} — ${formatDollars(expense.amountCents)} — paid by ${expense.paidByEmail}`}
        </li>
      ))}
    </ul>
  );
}

function SettlementsList({ settlements }: { settlements: SettlementDoc[] }) {
  if (settlements.length === 0) {
    return <p className="text-sm text-gray-600">No settlements yet.</p>;
  }
  return (
    <ul className="space-y-1">
      {settlements.map((settlement) => (
        <li key={settlement._id.toString()}>
          {`${settlement.fromEmail} paid ${settlement.toEmail} ${formatDollars(settlement.amountCents)}`}
        </li>
      ))}
    </ul>
  );
}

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
  try {
    assertGroupMember(group, email);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      notFound();
    }
    throw err;
  }
  if (!group) {
    // assertGroupMember already throws ForbiddenError for a null group;
    // this is just a type narrowing for TypeScript's benefit.
    notFound();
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

  const membersKey = group.memberEmails.join(",");

  return (
    <div className="p-4">
      <h1 className="text-xl font-semibold mb-4">{group.name}</h1>
      <MembersPanel groupId={id} memberEmails={group.memberEmails} />
      <AddExpenseForm key={`expense-${membersKey}`} groupId={id} memberEmails={group.memberEmails} />
      <h2 className="font-semibold mb-2">Expenses</h2>
      <ExpensesList expenses={expenses} />
      <h2 className="font-semibold mt-4 mb-2">Balances</h2>
      <BalancesPanel simplifiedDebts={simplifiedDebts} />
      <h2 className="font-semibold mb-2">Settlements</h2>
      <SettlementsList settlements={settlements} />
      <SettleUpForm key={`settle-${membersKey}`} groupId={id} memberEmails={group.memberEmails} />
    </div>
  );
}
