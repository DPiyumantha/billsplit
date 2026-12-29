"use client";

import { signOut } from "next-auth/react";

export default function SignOutButton() {
  return (
    <button
      type="button"
      onClick={() => signOut({ redirectTo: "/signin" })}
      className="min-h-11 shrink-0 cursor-pointer text-sm font-medium text-carbon hover:underline"
    >
      Sign out
    </button>
  );
}
