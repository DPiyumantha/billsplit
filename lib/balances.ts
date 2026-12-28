export type ExpenseRecord = {
  paidByEmail: string;
  amountCents: number;
  participantShares: Record<string, number>;
};

export type SettlementRecord = {
  fromEmail: string;
  toEmail: string;
  amountCents: number;
};

export function calculateNetBalances(
  expenses: ExpenseRecord[],
  settlements: SettlementRecord[],
): Record<string, number> {
  const net: Record<string, number> = {};

  for (const expense of expenses) {
    net[expense.paidByEmail] = (net[expense.paidByEmail] ?? 0) + expense.amountCents;
    for (const [email, share] of Object.entries(expense.participantShares)) {
      net[email] = (net[email] ?? 0) - share;
    }
  }

  for (const settlement of settlements) {
    net[settlement.fromEmail] = (net[settlement.fromEmail] ?? 0) + settlement.amountCents;
    net[settlement.toEmail] = (net[settlement.toEmail] ?? 0) - settlement.amountCents;
  }

  return net;
}

export function simplifyDebts(
  net: Record<string, number>,
): { from: string; to: string; amountCents: number }[] {
  const creditors: { email: string; amountCents: number }[] = [];
  const debtors: { email: string; amountCents: number }[] = [];

  for (const [email, amountCents] of Object.entries(net)) {
    if (amountCents > 0) creditors.push({ email, amountCents });
    else if (amountCents < 0) debtors.push({ email, amountCents: -amountCents });
  }

  const transactions: { from: string; to: string; amountCents: number }[] = [];

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort((a, b) => b.amountCents - a.amountCents);
    debtors.sort((a, b) => b.amountCents - a.amountCents);

    const creditor = creditors[0];
    const debtor = debtors[0];
    const amountCents = Math.min(creditor.amountCents, debtor.amountCents);

    transactions.push({ from: debtor.email, to: creditor.email, amountCents });

    creditor.amountCents -= amountCents;
    debtor.amountCents -= amountCents;

    if (creditor.amountCents === 0) creditors.shift();
    if (debtor.amountCents === 0) debtors.shift();
  }

  return transactions;
}
