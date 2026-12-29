"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function MembersPanel({
  groupId,
  memberEmails,
  onAdded,
}: {
  groupId: string;
  memberEmails: string[];
  onAdded?: () => void;
}) {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch(`/api/groups/${groupId}/members`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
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
      onAdded?.();
      router.refresh();
    } catch {
      setError("Network error — failed to add member");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mb-4">
      <ul className="mb-2">
        {memberEmails.map((memberEmail) => (
          <li key={memberEmail}>{memberEmail}</li>
        ))}
      </ul>
      <form onSubmit={handleSubmit} className="flex flex-col gap-2">
        {error && (
          <p role="alert" className="text-red-600 text-sm">
            {error}
          </p>
        )}
        <label htmlFor="member-email">Email</label>
        <input
          id="member-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="border border-gray-300 rounded px-2 py-1"
        />
        <button
          type="submit"
          disabled={submitting}
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-50"
        >
          Add member
        </button>
      </form>
    </div>
  );
}
