"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { parseDollarsToCents } from "@/lib/money";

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
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const amountCents = parseDollarsToCents(amountInput);
    if (amountCents === null) {
      setError("Enter a valid amount, e.g. 12.50");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/groups/${groupId}/settlements`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ fromEmail, toEmail, amountCents }),
      });

      if (!response.ok) {
        let message = "Failed to settle up";
        try {
          const data = await response.json();
          if (typeof data?.error === "string") message = data.error;
        } catch {
          // fall back to the generic message
        }
        setError(message);
        return;
      }

      setAmountInput("");
      onSettled?.();
      router.refresh();
    } catch {
      setError("Network error — failed to settle up");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 mb-4">
      {error && (
        <p role="alert" className="text-red-600 text-sm">
          {error}
        </p>
      )}

      <label htmlFor="settle-from">From</label>
      <select
        id="settle-from"
        value={fromEmail}
        onChange={(e) => setFromEmail(e.target.value)}
        className="border border-gray-300 rounded px-2 py-1"
      >
        {memberEmails.map((memberEmail) => (
          <option key={memberEmail} value={memberEmail}>
            {memberEmail}
          </option>
        ))}
      </select>

      <label htmlFor="settle-to">To</label>
      <select
        id="settle-to"
        value={toEmail}
        onChange={(e) => setToEmail(e.target.value)}
        className="border border-gray-300 rounded px-2 py-1"
      >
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
        className="border border-gray-300 rounded px-2 py-1"
      />

      <button
        type="submit"
        disabled={submitting}
        className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-50"
      >
        Settle up
      </button>
    </form>
  );
}
