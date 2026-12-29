"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { formatDollars } from "@/lib/money";
import type { ExpenseView } from "@/app/groups/[id]/ExpensesList";

export default function MembersPanel({
  groupId,
  memberEmails,
  displayNames = {},
  expenses = [],
  onAdded,
}: {
  groupId: string;
  memberEmails: string[];
  displayNames?: Record<string, string>;
  expenses?: ExpenseView[];
  onAdded?: () => void;
}) {
  const [email, setEmail] = useState("");
  const [choosingExpenses, setChoosingExpenses] = useState(false);
  const [expenseIds, setExpenseIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const expensesRef = useRef<HTMLFieldSetElement>(null);

  useEffect(() => {
    if (choosingExpenses) expensesRef.current?.focus();
  }, [choosingExpenses]);

  function stopChoosing() {
    setChoosingExpenses(false);
    setExpenseIds([]);
    setError(null);
  }

  function toggleExpense(id: string) {
    setExpenseIds((prev) => (prev.includes(id) ? prev.filter((e) => e !== id) : [...prev, id]));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const isNewMember = !memberEmails.includes(email.trim().toLowerCase());
    if (expenses.length > 0 && isNewMember && !choosingExpenses) {
      setChoosingExpenses(true);
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch(`/api/groups/${groupId}/members`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(choosingExpenses ? { email, expenseIds } : { email }),
      });

      if (!response.ok) {
        let message = "Failed to add member";
        try {
          const data = await response.json();
          if (typeof data?.error === "string") message = data.error;
        } catch {
          // fall back to the generic message
        }
        setError(message);
        return;
      }

      setEmail("");
      stopChoosing();
      onAdded?.();
      router.refresh();
    } catch {
      setError("Network error — failed to add member");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <ul className="mb-5 space-y-2">
        {memberEmails.map((memberEmail) => (
          <li key={memberEmail} className="wrap-anywhere">
            {displayNames[memberEmail] ?? memberEmail}
          </li>
        ))}
      </ul>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label htmlFor="member-email" className="field-label">
            Email
          </label>
          <input
            id="member-email"
            type="email"
            required
            readOnly={choosingExpenses}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="field"
          />
        </div>
        {choosingExpenses && (
          <fieldset ref={expensesRef} tabIndex={-1} className="min-w-0 outline-none">
            <legend className="field-label wrap-anywhere">
              Which expenses was {email} part of?
            </legend>
            <p className="mb-3 text-sm text-ink-soft">
              The ones you tick are split equally again to include them.
            </p>
            <div className="max-h-80 divide-y divide-rule overflow-y-auto rounded-md border border-edge bg-white">
              {expenses.map((expense) => {
                const isCustom = expense.splitType === "custom";
                return (
                  <label
                    key={expense.id}
                    className="flex cursor-pointer items-start gap-3 px-3 py-2.5 has-disabled:cursor-not-allowed"
                  >
                    <input
                      type="checkbox"
                      disabled={isCustom}
                      checked={expenseIds.includes(expense.id)}
                      onChange={() => toggleExpense(expense.id)}
                      className="mt-0.5 size-5 shrink-0 accent-carbon"
                    />
                    <span className="min-w-0 flex-1 wrap-anywhere">
                      {expense.description}
                      {isCustom && (
                        <span className="block text-sm text-ink-soft">
                          Custom split. Add them first, then edit this expense.
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {formatDollars(expense.amountCents)}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <button type="submit" disabled={submitting} className="btn btn-secondary">
          {submitting
            ? "Adding member…"
            : !choosingExpenses
              ? "Add member"
              : expenseIds.length === 0
                ? "Add to group only"
                : `Add to group and ${expenseIds.length} ${expenseIds.length === 1 ? "expense" : "expenses"}`}
        </button>
        {choosingExpenses && (
          <button type="button" onClick={stopChoosing} className="btn-quiet">
            Cancel
          </button>
        )}
      </form>
    </>
  );
}
