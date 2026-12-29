export default function BalancesPanel({
  simplifiedDebts,
}: {
  simplifiedDebts: { from: string; to: string; amountCents: number }[];
}) {
  return (
    <ul className="mb-4 space-y-1">
      {simplifiedDebts.map((debt, index) => (
        <li key={index}>
          {`${debt.from} owes ${debt.to} $${(debt.amountCents / 100).toFixed(2)}`}
        </li>
      ))}
    </ul>
  );
}
