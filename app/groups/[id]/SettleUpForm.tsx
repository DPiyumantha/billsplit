"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SettleUpForm({
  groupId,
  memberEmails,
  onSettled,
}: {
  groupId: string;
  memberEmails: string[];
  onSettled?: () => void;
}) {
  const [fromEmail, setFromEmail] = useState(memberEmails[0] ?? "");
  const [toEmail, setToEmail] = useState(memberEmails[1] ?? memberEmails[0] ?? "");
  const [amountInput, setAmountInput] = useState("");
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const amountCents = Math.round(parseFloat(amountInput) * 100);

    const response = await fetch(`/api/groups/${groupId}/settlements`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fromEmail, toEmail, amountCents }),
    });

    if (response.ok) {
      setAmountInput("");
      onSettled?.();
      router.refresh();
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <label htmlFor="settle-from">From</label>
      <select id="settle-from" value={fromEmail} onChange={(e) => setFromEmail(e.target.value)}>
        {memberEmails.map((memberEmail) => (
          <option key={memberEmail} value={memberEmail}>
            {memberEmail}
          </option>
        ))}
      </select>

      <label htmlFor="settle-to">To</label>
      <select id="settle-to" value={toEmail} onChange={(e) => setToEmail(e.target.value)}>
        {memberEmails.map((memberEmail) => (
          <option key={memberEmail} value={memberEmail}>
            {memberEmail}
          </option>
        ))}
      </select>

      <label htmlFor="settle-amount">Amount</label>
      <input
        id="settle-amount"
        type="text"
        value={amountInput}
        onChange={(e) => setAmountInput(e.target.value)}
      />

      <button type="submit">Settle up</button>
    </form>
  );
}
