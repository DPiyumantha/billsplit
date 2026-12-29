"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatDollars, parseDollarsToCents } from "@/lib/money";
import type { ExpenseView } from "@/app/groups/[id]/ExpensesList";

function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

export default function ExpenseForm({
  groupId,
  currentUserEmail,
  memberEmails,
  displayNames = {},
  expense,
  onSaved,
  onCancel,
}: {
  groupId: string;
  currentUserEmail: string;
  memberEmails: string[];
  displayNames?: Record<string, string>;
  /** The expense to edit. Leave out to add a new one. */
  expense?: ExpenseView;
  onSaved?: () => void;
  onCancel?: () => void;
}) {
  const [description, setDescription] = useState(expense?.description ?? "");
  const [amountInput, setAmountInput] = useState(
    expense ? centsToInput(expense.amountCents) : "",
  );
  const [paidByEmail, setPaidByEmail] = useState(expense?.paidByEmail ?? currentUserEmail);
  const [participantEmails, setParticipantEmails] = useState<string[]>(
    expense ? Object.keys(expense.participantShares) : memberEmails,
  );
  const [splitType, setSplitType] = useState<"equal" | "custom">(expense?.splitType ?? "equal");
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(expense?.participantShares ?? {}).map(([email, cents]) => [
        email,
        centsToInput(cents),
      ]),
    ),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const idPrefix = expense ? `expense-${expense.id}` : "expense";
  const action = expense ? "save" : "add";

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
    if (participantEmails.length === 0) {
      setError("Choose at least one participant");
      return;
    }

    const body: {
      description: string;
      amountCents: number;
      paidByEmail: string;
      splitType: "equal" | "custom";
      participantEmails: string[];
      customShares?: Record<string, number>;
    } = {
      description,
      amountCents,
      paidByEmail,
      splitType,
      participantEmails,
    };

    if (splitType === "custom") {
      const customShares: Record<string, number> = {};
      for (const email of participantEmails) {
        const raw = customAmounts[email] ?? "";
        const cents = raw.trim() === "" ? 0 : parseDollarsToCents(raw);
        if (cents === null) {
          setError(`Enter a valid amount for ${displayNames[email] ?? email}, e.g. 12.50`);
          return;
        }
        customShares[email] = cents;
      }
      const total = Object.values(customShares).reduce((sum, share) => sum + share, 0);
      if (total !== amountCents) {
        setError(
          `Custom amounts add up to ${formatDollars(total)}, but the expense is ${formatDollars(amountCents)}`,
        );
        return;
      }
      body.customShares = customShares;
    }

    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/groups/${groupId}/expenses${expense ? `/${expense.id}` : ""}`,
        {
          method: expense ? "PUT" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        },
      );

      if (!response.ok) {
        let message = `Failed to ${action} expense`;
        try {
          const data = await response.json();
          if (typeof data?.error === "string") message = data.error;
        } catch {
          // fall back to the generic message
        }
        setError(message);
        return;
      }

      if (!expense) {
        setDescription("");
        setAmountInput("");
        setPaidByEmail(currentUserEmail);
        setCustomAmounts({});
      }
      onSaved?.();
      router.refresh();
    } catch {
      setError(`Network error — failed to ${action} expense`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div>
        <label htmlFor={`${idPrefix}-description`} className="field-label">
          Description
        </label>
        <input
          id={`${idPrefix}-description`}
          type="text"
          autoFocus={expense !== undefined}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="field"
        />
      </div>

      <div>
        <label htmlFor={`${idPrefix}-amount`} className="field-label">
          Amount
        </label>
        <div className="relative">
          <span aria-hidden="true" className="absolute inset-y-0 left-3 flex items-center text-ink-soft">
            $
          </span>
          <input
            id={`${idPrefix}-amount`}
            type="text"
            inputMode="decimal"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            className="field pl-7 tabular-nums"
          />
        </div>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-paid-by`} className="field-label">
          Paid by
        </label>
        <select
          id={`${idPrefix}-paid-by`}
          value={paidByEmail}
          onChange={(e) => setPaidByEmail(e.target.value)}
          className="field"
        >
          {memberEmails.map((email) => (
            <option key={email} value={email}>
              {displayNames[email] ?? email}
              {email === currentUserEmail && " (you)"}
            </option>
          ))}
        </select>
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
            <span className="min-w-0 wrap-anywhere">{displayNames[email] ?? email}</span>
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
                  htmlFor={`${idPrefix}-custom-${email}`}
                  className="mb-1.5 block text-sm text-ink-soft wrap-anywhere"
                >{`Amount for ${displayNames[email] ?? email}`}</label>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-3 flex items-center text-ink-soft"
                  >
                    $
                  </span>
                  <input
                    id={`${idPrefix}-custom-${email}`}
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
        {expense
          ? submitting
            ? "Saving changes…"
            : "Save changes"
          : submitting
            ? "Adding expense…"
            : "Add expense"}
      </button>
      {onCancel && (
        <button type="button" onClick={onCancel} className="btn-quiet">
          Cancel
        </button>
      )}
    </form>
  );
}
