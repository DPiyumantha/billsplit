"use client";

import { signIn } from "next-auth/react";

export default function SignInPage() {
  return (
    <button
      type="button"
      onClick={() => signIn("google", { redirectTo: "/dashboard" })}
      className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
    >
      Sign in with Google
    </button>
  );
}
