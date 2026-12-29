import Link from "next/link";

export default function AppShell({ email, children }: { email: string; children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-rule">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-4 sm:px-8">
          <Link href="/dashboard" className="text-lg font-bold font-stretch-expanded tracking-tight">
            Billsplit
          </Link>
          <p className="truncate text-sm text-ink-soft">{email}</p>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pt-8 pb-20 sm:px-8 sm:pt-12">{children}</main>
    </>
  );
}
