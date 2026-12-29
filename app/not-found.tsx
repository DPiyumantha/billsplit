import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center px-4 sm:px-8">
      <h1 className="text-3xl sm:text-4xl">We can’t find that page</h1>
      <p className="mt-3 mb-8 text-ink-soft">
        The link may be wrong, or it’s a group you haven’t been added to. Ask someone in the group to
        add your email.
      </p>
      <Link href="/dashboard" className="btn">
        Go to your groups
      </Link>
    </main>
  );
}
