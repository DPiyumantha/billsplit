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
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const response = await fetch(`/api/groups/${groupId}/members`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });

    if (response.ok) {
      setEmail("");
      onAdded?.();
      router.refresh();
    }
  }

  return (
    <div>
      <ul>
        {memberEmails.map((memberEmail) => (
          <li key={memberEmail}>{memberEmail}</li>
        ))}
      </ul>
      <form onSubmit={handleSubmit}>
        <label htmlFor="member-email">Email</label>
        <input
          id="member-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button type="submit">Add member</button>
      </form>
    </div>
  );
}
