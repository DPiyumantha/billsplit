"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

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
  const router = useRouter();

  function toggleParticipant(email: string) {
    setParticipantEmails((prev) =>
      prev.includes(email) ? prev.filter((e) => e !== email) : [...prev, email],
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const amountCents = Math.round(parseFloat(amountInput) * 100);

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
        customShares[email] = Math.round(parseFloat(customAmounts[email] ?? "0") * 100);
      }
      body.customShares = customShares;
    }

    const response = await fetch(`/api/groups/${groupId}/expenses`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

    if (response.ok) {
      setDescription("");
      setAmountInput("");
      setCustomAmounts({});
      onAdded?.();
      router.refresh();
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <label htmlFor="expense-description">Description</label>
      <input
        id="expense-description"
        type="text"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />

      <label htmlFor="expense-amount">Amount</label>
      <input
        id="expense-amount"
        type="text"
        value={amountInput}
        onChange={(e) => setAmountInput(e.target.value)}
      />

      <fieldset>
        <legend>Participants</legend>
        {memberEmails.map((email) => (
          <label key={email}>
            <input
              type="checkbox"
              checked={participantEmails.includes(email)}
              onChange={() => toggleParticipant(email)}
            />
            {email}
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>Split type</legend>
        <label>
          <input
            type="radio"
            name="splitType"
            value="equal"
            checked={splitType === "equal"}
            onChange={() => setSplitType("equal")}
          />
          Equal
        </label>
        <label>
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
        <fieldset>
          <legend>Custom amounts</legend>
          {participantEmails.map((email) => (
            <div key={email}>
              <label htmlFor={`custom-amount-${email}`}>{`Amount for ${email}`}</label>
              <input
                id={`custom-amount-${email}`}
                type="text"
                value={customAmounts[email] ?? ""}
                onChange={(e) =>
                  setCustomAmounts((prev) => ({ ...prev, [email]: e.target.value }))
                }
              />
            </div>
          ))}
        </fieldset>
      )}

      <button type="submit">Add expense</button>
    </form>
  );
}
