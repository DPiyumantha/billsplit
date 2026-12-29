import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { requireSessionEmail, assertGroupMember, ForbiddenError } from "@/lib/auth-helpers";
import { getDb } from "@/lib/mongodb";
import { getGroupById, normalizeEmail } from "@/lib/groups";
import { listExpensesForGroup, type ExpenseDoc } from "@/lib/expenses";
import { listSettlementsForGroup, type SettlementDoc } from "@/lib/settlements";
import { calculateNetBalances, simplifyDebts } from "@/lib/balances";
import { getDisplayNames } from "@/lib/users";
import { formatDollars } from "@/lib/money";
import AppShell from "@/app/AppShell";
import MembersPanel from "@/app/groups/[id]/MembersPanel";
import AddExpenseForm from "@/app/groups/[id]/AddExpenseForm";
import BalancesPanel from "@/app/groups/[id]/BalancesPanel";
import SettleUpForm from "@/app/groups/[id]/SettleUpForm";

function ExpensesList({
  expenses,
  displayNames,
}: {
  expenses: ExpenseDoc[];
  displayNames: Record<string, string>;
}) {
  if (expenses.length === 0) {
    return (
      <p className="border-t border-rule py-5 text-ink-soft">
        No expenses yet. Add the first one and it’ll show up here.
      </p>
    );
  }
  return (
    <ul className="border-t border-rule">
      {expenses.map((expense) => (
        <li
          key={expense._id.toString()}
          className="flex items-baseline justify-between gap-6 border-b border-rule py-4"
        >
          <div className="min-w-0 wrap-anywhere">
            <p className="font-semibold">{expense.description}</p>
            <p className="mt-0.5 text-sm text-ink-soft">
              Paid by {displayNames[expense.paidByEmail] ?? expense.paidByEmail}
            </p>
          </div>
          <p className="shrink-0 text-lg font-semibold tabular-nums">
            {formatDollars(expense.amountCents)}
          </p>
        </li>
      ))}
    </ul>
  );
}

function SettlementsList({
  settlements,
  displayNames,
}: {
  settlements: SettlementDoc[];
  displayNames: Record<string, string>;
}) {
  if (settlements.length === 0) {
    return (
      <p className="border-t border-rule py-5 text-ink-soft">
        No settlements yet. When someone pays another member back, record it with Settle up.
      </p>
    );
  }
  return (
    <ul className="border-t border-rule">
      {settlements.map((settlement) => (
        <li
          key={settlement._id.toString()}
          className="flex items-baseline justify-between gap-6 border-b border-rule py-4"
        >
          <p className="min-w-0 wrap-anywhere">
            {displayNames[settlement.fromEmail] ?? settlement.fromEmail}{" "}
            <span className="text-ink-soft">paid</span>{" "}
            {displayNames[settlement.toEmail] ?? settlement.toEmail}
          </p>
          <p className="shrink-0 font-semibold tabular-nums">
            {formatDollars(settlement.amountCents)}
          </p>
        </li>
      ))}
    </ul>
  );
}

function YourPosition({ netCents }: { netCents: number }) {
  if (netCents === 0) return <>You’re settled up</>;
  return (
    <>
      {netCents > 0 ? "You’re owed" : "You owe"}{" "}
      <span className="tabular-nums">{formatDollars(Math.abs(netCents))}</span>
    </>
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
  const displayNames = await getDisplayNames(db, group.memberEmails);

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
  const yourNetCents = netBalances[normalizeEmail(email)] ?? 0;
  const positionColor =
    yourNetCents > 0 ? "bg-canary" : yourNetCents < 0 ? "bg-pink-copy" : "bg-sheet";

  return (
    <AppShell email={email}>
      <Link href="/dashboard" className="text-sm font-medium text-carbon hover:underline">
        All groups
      </Link>
      <h1 className="mt-2 mb-6 text-2xl wrap-anywhere sm:text-3xl">{group.name}</h1>

      <section
        className={`grid gap-x-16 gap-y-8 rounded-lg p-6 sm:p-8 lg:grid-cols-2 ${positionColor}`}
      >
        <p className="text-4xl leading-[1.05] font-semibold font-stretch-semi-expanded tracking-tight text-balance wrap-anywhere sm:text-5xl">
          <YourPosition netCents={yourNetCents} />
        </p>
        <div>
          <h2 className="mb-2 text-lg">Balances</h2>
          <BalancesPanel simplifiedDebts={simplifiedDebts} displayNames={displayNames} />
        </div>
      </section>

      <nav aria-label="Group actions" className="mt-4 grid grid-cols-2 gap-3 lg:hidden">
        <a href="#add-expense" className="btn">
          Add expense
        </a>
        <a href="#settle-up" className="btn btn-secondary">
          Settle up
        </a>
      </nav>

      <div className="mt-12 grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16">
        <div className="space-y-12">
          <section>
            <h2 className="mb-4 text-xl">Expenses</h2>
            <ExpensesList expenses={expenses} displayNames={displayNames} />
          </section>
          <section>
            <h2 className="mb-4 text-xl">Settlements</h2>
            <SettlementsList settlements={settlements} displayNames={displayNames} />
          </section>
        </div>

        <div className="divide-y divide-rule rounded-lg bg-sheet px-5 sm:px-6">
          <section id="add-expense" className="scroll-mt-4 py-6">
            <h2 className="mb-4 text-xl">Add an expense</h2>
            <AddExpenseForm
              key={`expense-${membersKey}`}
              groupId={id}
              currentUserEmail={normalizeEmail(email)}
              memberEmails={group.memberEmails}
              displayNames={displayNames}
            />
          </section>
          <section id="settle-up" className="scroll-mt-4 py-6">
            <h2 className="mb-4 text-xl">Settle up</h2>
            <SettleUpForm
              key={`settle-${membersKey}`}
              groupId={id}
              memberEmails={group.memberEmails}
              displayNames={displayNames}
            />
          </section>
          <section className="py-6">
            <h2 className="mb-4 text-xl">Members</h2>
            <MembersPanel
              groupId={id}
              memberEmails={group.memberEmails}
              displayNames={displayNames}
            />
          </section>
        </div>
      </div>
    </AppShell>
  );
}
