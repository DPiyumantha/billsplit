import { formatDollars } from "@/lib/money";

export default function BalancesPanel({
  simplifiedDebts,
  displayNames = {},
}: {
  simplifiedDebts: { from: string; to: string; amountCents: number }[];
  displayNames?: Record<string, string>;
}) {
  if (simplifiedDebts.length === 0) {
    return <p>Nobody owes anything.</p>;
  }
  return (
    <ul className="divide-y divide-ink/20">
      {simplifiedDebts.map((debt, index) => (
        <li key={index} className="flex items-baseline justify-between gap-6 py-2.5">
          <span className="min-w-0 wrap-anywhere">{`${displayNames[debt.from] ?? debt.from} owes ${displayNames[debt.to] ?? debt.to}`}</span>{" "}
          <span className="shrink-0 font-semibold tabular-nums">{formatDollars(debt.amountCents)}</span>
        </li>
      ))}
    </ul>
  );
}
