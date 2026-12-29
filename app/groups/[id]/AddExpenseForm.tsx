"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { parseDollarsToCents } from "@/lib/money";

export default function AddExpenseForm({
  groupId,
  memberEmails,
  onAdded,
}: {
  groupId: string;
  memberEmails: string[];
  onAdded?: () => void;
}) {
  const [description, setDescription] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [participantEmails, setParticipantEmails] = useState<string[]>(memberEmails);
  const [splitType, setSplitType] = useState<"equal" | "custom">("equal");
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  function toggleParticipant(email: string) {
    setParticipantEmails((prev) =>
      prev.includes(email) ? prev.filter((e) => e !== email) : [...prev, email],
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const amountCents = parseDollarsToCents(amountInput);
    if (amountCents === null) {
      setError("Enter a valid amount, e.g. 12.50");
      return;
    }

    const body: {
      description: string;
      amountCents: number;
      splitType: "equal" | "custom";
      participantEmails: string[];
      customShares?: Record<string, number>;
    } = {
      description,
      amountCents,
      splitType,
      participantEmails,
    };

    if (splitType === "custom") {
      const customShares: Record<string, number> = {};
      for (const email of participantEmails) {
        const raw = customAmounts[email] ?? "";
        const cents = raw.trim() === "" ? 0 : parseDollarsToCents(raw);
        if (cents === null) {
          setError(`Enter a valid amount for ${email}, e.g. 12.50`);
          return;
        }
        customShares[email] = cents;
      }
      body.customShares = customShares;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/groups/${groupId}/expenses`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        let message = "Failed to add expense";
        try {
          const data = await response.json();
          if (typeof data?.error === "string") message = data.error;
        } catch {
          // fall back to the generic message
        }
        setError(message);
        return;
      }

      setDescription("");
      setAmountInput("");
      setCustomAmounts({});
      onAdded?.();
      router.refresh();
    } catch {
      setError("Network error — failed to add expense");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <p className="text-sm text-ink-soft">You will be recorded as the payer for this expense.</p>

      <div>
        <label htmlFor="expense-description" className="field-label">
          Description
        </label>
        <input
          id="expense-description"
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="field"
        />
      </div>

      <div>
        <label htmlFor="expense-amount" className="field-label">
          Amount
        </label>
        <div className="relative">
          <span aria-hidden="true" className="absolute inset-y-0 left-3 flex items-center text-ink-soft">
            $
          </span>
          <input
            id="expense-amount"
            type="text"
            inputMode="decimal"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            className="field pl-7 tabular-nums"
          />
        </div>
      </div>

      <fieldset className="min-w-0">
        <legend className="field-label">Participants</legend>
        {memberEmails.map((email) => (
          <label key={email} className="flex min-h-10 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={participantEmails.includes(email)}
              onChange={() => toggleParticipant(email)}
              className="size-5 shrink-0 cursor-pointer accent-carbon"
            />
            <span className="min-w-0 wrap-anywhere">{email}</span>
          </label>
        ))}
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="field-label">Split type</legend>
        <div className="grid grid-cols-2 gap-1 rounded-md border border-edge bg-white p-1">
          {(["equal", "custom"] as const).map((type) => (
            <label
              key={type}
              className="flex min-h-9 cursor-pointer items-center justify-center rounded-sm font-medium transition-colors hover:bg-sheet has-checked:bg-ink has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-carbon"
            >
              <input
                type="radio"
                name="splitType"
                value={type}
                checked={splitType === type}
                onChange={() => setSplitType(type)}
                className="sr-only"
              />
              {type === "equal" ? "Equal" : "Custom"}
            </label>
          ))}
        </div>
      </fieldset>

      {splitType === "custom" && (
        <fieldset className="min-w-0">
          <legend className="field-label">Custom amounts</legend>
          <div className="space-y-3">
            {participantEmails.map((email) => (
              <div key={email}>
                <label
                  htmlFor={`custom-amount-${email}`}
                  className="mb-1.5 block text-sm text-ink-soft wrap-anywhere"
                >{`Amount for ${email}`}</label>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-3 flex items-center text-ink-soft"
                  >
                    $
                  </span>
                  <input
                    id={`custom-amount-${email}`}
                    type="text"
                    inputMode="decimal"
                    value={customAmounts[email] ?? ""}
                    onChange={(e) =>
                      setCustomAmounts((prev) => ({ ...prev, [email]: e.target.value }))
                    }
                    className="field pl-7 tabular-nums"
                  />
                </div>
              </div>
            ))}
          </div>
        </fieldset>
      )}

      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}

      <button type="submit" disabled={submitting} className="btn">
        {submitting ? "Adding expense…" : "Add expense"}
      </button>
    </form>
  );
}
