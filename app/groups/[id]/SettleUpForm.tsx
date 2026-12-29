"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { parseAmountToCents } from "@/lib/money";

export default function SettleUpForm({
  groupId,
  memberEmails,
  displayNames = {},
  onSettled,
}: {
  groupId: string;
  memberEmails: string[];
  displayNames?: Record<string, string>;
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

    const amountCents = parseAmountToCents(amountInput);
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
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div>
        <label htmlFor="settle-from" className="field-label">
          From
        </label>
        <select
          id="settle-from"
          value={fromEmail}
          onChange={(e) => setFromEmail(e.target.value)}
          className="field"
        >
          {memberEmails.map((memberEmail) => (
            <option key={memberEmail} value={memberEmail}>
              {displayNames[memberEmail] ?? memberEmail}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="settle-to" className="field-label">
          To
        </label>
        <select
          id="settle-to"
          value={toEmail}
          onChange={(e) => setToEmail(e.target.value)}
          className="field"
        >
          {memberEmails.map((memberEmail) => (
            <option key={memberEmail} value={memberEmail}>
              {displayNames[memberEmail] ?? memberEmail}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="settle-amount" className="field-label">
          Amount
        </label>
        <div className="relative">
          <span aria-hidden="true" className="absolute inset-y-0 left-3 flex items-center text-ink-soft">
            LKR
          </span>
          <input
            id="settle-amount"
            type="text"
            inputMode="decimal"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            className="field pl-13 tabular-nums"
          />
        </div>
      </div>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <button type="submit" disabled={submitting} className="btn btn-secondary">
        {submitting ? "Settling up…" : "Settle up"}
      </button>
    </form>
  );
}
