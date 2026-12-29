export default function BalancesPanel({
  simplifiedDebts,
}: {
  simplifiedDebts: { from: string; to: string; amountCents: number }[];
}) {
  return (
    <ul>
      {simplifiedDebts.map((debt, index) => (
        <li key={index}>
          {`${debt.from} owes ${debt.to} $${(debt.amountCents / 100).toFixed(2)}`}
        </li>
      ))}
    </ul>
  );
}
