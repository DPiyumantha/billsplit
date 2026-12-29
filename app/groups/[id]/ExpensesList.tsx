"use client";

import { useState } from "react";
import { formatDollars } from "@/lib/money";
import ExpenseForm from "@/app/groups/[id]/ExpenseForm";

export type ExpenseView = {
  id: string;
  description: string;
  amountCents: number;
  paidByEmail: string;
  participantShares: Record<string, number>;
  splitType: "equal" | "custom";
};

export default function ExpensesList({
  groupId,
  currentUserEmail,
  memberEmails,
  displayNames = {},
  expenses,
}: {
  groupId: string;
  currentUserEmail: string;
  memberEmails: string[];
  displayNames?: Record<string, string>;
  expenses: ExpenseView[];
}) {
  const [editingId, setEditingId] = useState<string | null>(null);

  function closeEditor(id: string) {
    setEditingId(null);
    document.getElementById(`edit-${id}`)?.focus();
  }

  if (expenses.length === 0) {
    return (
      <p className="border-t border-rule py-5 text-ink-soft">
        No expenses yet. Add the first one and it’ll show up here.
      </p>
    );
  }
  return (
    <ul className="border-t border-rule">
      {expenses.map((expense) => (
        <li key={expense.id} className="border-b border-rule py-4">
          <div className="flex items-start justify-between gap-6">
            <div className="min-w-0 wrap-anywhere">
              <p className="font-semibold">{expense.description}</p>
              <p className="mt-0.5 text-sm text-ink-soft">
                Paid by {displayNames[expense.paidByEmail] ?? expense.paidByEmail}, split between{" "}
                {Object.keys(expense.participantShares)
                  .map((email) => displayNames[email] ?? email)
                  .join(", ")}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end">
              <p className="text-lg leading-6 font-semibold tabular-nums">
                {formatDollars(expense.amountCents)}
              </p>
              <button
                type="button"
                id={`edit-${expense.id}`}
                aria-label={`Edit ${expense.description}`}
                aria-expanded={editingId === expense.id}
                onClick={() => setEditingId(editingId === expense.id ? null : expense.id)}
                className="btn-quiet -mb-3 pl-4"
              >
                Edit
              </button>
            </div>
          </div>
          {editingId === expense.id && (
            <div className="mt-4 rounded-lg bg-sheet p-5 sm:p-6">
              <ExpenseForm
                // Start again from the latest data if the expense changes underneath.
                key={JSON.stringify(expense)}
                groupId={groupId}
                currentUserEmail={currentUserEmail}
                memberEmails={memberEmails}
                displayNames={displayNames}
                expense={expense}
                onSaved={() => closeEditor(expense.id)}
                onCancel={() => closeEditor(expense.id)}
              />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
