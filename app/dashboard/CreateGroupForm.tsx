"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function CreateGroupForm({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState("");
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const response = await fetch("/api/groups", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });

    if (response.ok) {
      setName("");
      onCreated();
      router.refresh();
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <label htmlFor="group-name">Group name</label>
      <input
        id="group-name"
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit">Create</button>
    </form>
  );
}
