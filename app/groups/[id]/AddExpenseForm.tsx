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
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 mb-4">
      {error && (
        <p role="alert" className="text-red-600 text-sm">
          {error}
        </p>
      )}

      <p className="text-sm text-gray-600">You will be recorded as the payer for this expense.</p>

      <label htmlFor="expense-description">Description</label>
      <input
        id="expense-description"
        type="text"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        className="border border-gray-300 rounded px-2 py-1"
      />

      <label htmlFor="expense-amount">Amount</label>
      <input
        id="expense-amount"
        type="text"
        value={amountInput}
        onChange={(e) => setAmountInput(e.target.value)}
        className="border border-gray-300 rounded px-2 py-1"
      />

      <fieldset className="border border-gray-300 rounded p-2">
        <legend>Participants</legend>
        {memberEmails.map((email) => (
          <label key={email} className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={participantEmails.includes(email)}
              onChange={() => toggleParticipant(email)}
            />
            {email}
          </label>
        ))}
      </fieldset>

      <fieldset className="border border-gray-300 rounded p-2">
        <legend>Split type</legend>
        <label className="flex items-center gap-1">
          <input
            type="radio"
            name="splitType"
            value="equal"
            checked={splitType === "equal"}
            onChange={() => setSplitType("equal")}
          />
          Equal
        </label>
        <label className="flex items-center gap-1">
          <input
            type="radio"
            name="splitType"
            value="custom"
            checked={splitType === "custom"}
            onChange={() => setSplitType("custom")}
          />
          Custom
        </label>
      </fieldset>

      {splitType === "custom" && (
        <fieldset className="border border-gray-300 rounded p-2">
          <legend>Custom amounts</legend>
          {participantEmails.map((email) => (
            <div key={email} className="flex flex-col gap-1">
              <label htmlFor={`custom-amount-${email}`}>{`Amount for ${email}`}</label>
              <input
                id={`custom-amount-${email}`}
                type="text"
                value={customAmounts[email] ?? ""}
                onChange={(e) =>
                  setCustomAmounts((prev) => ({ ...prev, [email]: e.target.value }))
                }
                className="border border-gray-300 rounded px-2 py-1"
              />
            </div>
          ))}
        </fieldset>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-50"
      >
        Add expense
      </button>
    </form>
  );
}
