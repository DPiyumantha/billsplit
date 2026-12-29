"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function MembersPanel({
  groupId,
  memberEmails,
  displayNames = {},
  onAdded,
}: {
  groupId: string;
  memberEmails: string[];
  displayNames?: Record<string, string>;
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
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="field"
          />
        </div>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <button type="submit" disabled={submitting} className="btn btn-secondary">
          {submitting ? "Adding member…" : "Add member"}
        </button>
      </form>
    </>
  );
}
