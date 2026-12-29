"use client";

import { signIn } from "next-auth/react";

const COPY_POSITIONS = [
  { name: "Priya", className: "animate-peel z-0 bg-pink-copy translate-x-10 translate-y-28 rotate-6 sm:translate-x-20" },
  { name: "Jon", className: "animate-peel z-10 bg-canary translate-x-5 translate-y-14 rotate-3 sm:translate-x-10" },
  { name: "Maya", className: "z-20 bg-white" },
];

function ReceiptExample() {
  return (
    <div
      role="img"
      aria-label="Example: an LKR 8,400.00 dinner split equally, LKR 2,800.00 each for Maya, Jon and Priya"
      className="relative h-80 w-64 sm:w-72"
    >
      {COPY_POSITIONS.map(({ name, className }) => (
        <div
          key={name}
          className={`absolute inset-x-0 top-0 flex h-48 flex-col rounded-sm p-6 shadow-[0_2px_10px_rgb(27_34_80/0.16)] ${className}`}
        >
          <p className="font-semibold">Dinner</p>
          <p className="mt-1 flex justify-between text-sm text-ink-soft">
            Total <span className="tabular-nums">LKR 8,400.00</span>
          </p>
          <p className="mt-auto flex items-baseline justify-between border-t border-dashed border-edge pt-4">
            {name}
            <span className="text-2xl font-semibold tabular-nums">LKR 2,800.00</span>
          </p>
        </div>
      ))}
    </div>
  );
}

export default function SignInPage() {
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-12 lg:px-16">
        <p className="text-lg font-bold font-stretch-expanded tracking-tight">Billsplit</p>
        <div className="my-auto max-w-md py-16">
          <h1 className="text-4xl leading-[1.05] sm:text-6xl">Know who owes whom</h1>
          <p className="mt-5 mb-9 text-lg text-ink-soft">
            Add what you spent and who shared it. Billsplit keeps the running total and works out who
            should pay whom.
          </p>
          <button
            type="button"
            onClick={() => signIn("google", { redirectTo: "/dashboard" })}
            className="btn w-full sm:w-auto"
          >
            <span className="rounded-sm bg-white p-1">
              <svg viewBox="0 0 48 48" className="size-4" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
            </span>
            Sign in with Google
          </button>
        </div>
      </div>
      <div className="flex items-center justify-center overflow-hidden bg-sheet py-16 pr-12">
        <ReceiptExample />
      </div>
    </main>
  );
}
