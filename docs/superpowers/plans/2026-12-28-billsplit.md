# Billsplit (Splitwise Clone) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A minimal, deployable Splitwise-style web app: Google sign-in, groups invited by email, expenses split equally or custom, balances, settle-up.

**Architecture:** Single Next.js (App Router, TypeScript) project — no separate backend. API route handlers (Node runtime) talk to MongoDB directly via a cached driver client. Auth.js (NextAuth v5) with the Google provider and MongoDB adapter handles sign-in and session storage. Email address is the canonical identity for group membership, so a member can be invited before they ever sign in. Tailwind CSS for styling. Deployed as-is to Vercel.

**Tech Stack:** Next.js 15 (App Router) + TypeScript, MongoDB driver (`mongodb`), `next-auth` v5 + `@auth/mongodb-adapter`, `zod` for validation, Tailwind CSS, Vitest + React Testing Library + `mongodb-memory-server` for tests.

**Spec:** This plan (no separate spec doc — requirements come directly from the approved chat plan: Google sign-in, groups by email invite, add bills, split, settle up, Vercel-deployable, security-conscious).

## Global Constraints

- API routes that touch MongoDB run on the Node.js runtime, not Edge (the `mongodb` driver needs Node APIs).
- All monetary amounts are stored and computed as integer cents — never floats — to avoid rounding bugs.
- Secrets (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MONGODB_URI`, `AUTH_SECRET`) come only from environment variables, documented in `SETUP.md`, never committed.
- Email is the canonical identity for group membership throughout (groups, expenses, settlements key on email, not just user id), so uninvited/not-yet-registered emails can still be added to a group.
- Every mutating API route requires an authenticated session and verifies the caller is a member of the group being acted on.
- Target deploy: Vercel, single project, no separate backend service.

## Review Focus

- A non-member requesting or mutating a group's data must get 403, not a data leak or silent no-op.
- A custom-split expense whose participant shares don't sum to the total amount must be rejected (400), not silently misallocated.
- Splitting an odd amount equally among N people (e.g. 1000 cents / 3) must not lose or gain a cent across participants.
- Re-adding an email that is already a group member must not create a duplicate membership or error unhelpfully.
- Rapid repeated requests to a mutation endpoint must be throttled (429) after a configured threshold, as basic abuse/DDoS mitigation.

---

### Task 1: Project Scaffold & Health Check

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `tailwind.config.ts`, `postcss.config.js`, `vitest.config.ts`
- Create: `app/layout.tsx`, `app/globals.css`
- Create: `app/api/health/route.ts`
- Create: `.env.example`, `.gitignore`
- Test: `tests/api/health.test.ts`

**Interfaces:**
- Produces: `GET` handler in `app/api/health/route.ts` returning `{ status: "ok" }` with HTTP 200 — used as the smoke test for later deploy config.

- [ ] **Step 1: Scaffold Next.js + TypeScript + Tailwind project** (`npx create-next-app` equivalent manual setup: `package.json` with `next`, `react`, `react-dom`, `typescript`, `tailwindcss`, `postcss`, `autoprefixer`; `tsconfig.json` with strict mode on)
- [ ] **Step 2: Add test tooling to `package.json`**: `vitest`, `@vitejs/plugin-react`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `mongodb-memory-server`, plus a `"test": "vitest run"` script
- [ ] **Step 3: Write the failing test** for the health route:

```ts
import { GET } from "@/app/api/health/route";

test("health check returns ok", async () => {
  const res = await GET();
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
});
```

- [ ] **Step 4: Run test to verify it fails** — `npm test` — expected: FAIL, module not found
- [ ] **Step 5: Implement `app/api/health/route.ts`** exporting `GET(): Promise<Response>` returning `Response.json({ status: "ok" })`
- [ ] **Step 6: Run test to verify it passes** — `npm test` — expected: PASS
- [ ] **Step 7: Add `.env.example`** listing `MONGODB_URI`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `AUTH_SECRET`, `NEXTAUTH_URL` with placeholder values and no real secrets
- [ ] **Step 8: Commit** — `git init` (if not already a repo) then commit scaffold + health check

---

### Task 2: MongoDB Client Singleton

**Files:**
- Create: `lib/mongodb.ts`
- Test: `tests/lib/mongodb.test.ts`

**Interfaces:**
- Produces: `getDb(): Promise<Db>` — returns the cached database handle. All later data-access modules import this.
- Produces: `clientPromise: Promise<MongoClient>` — the same cached underlying client, exposed as a raw promise. `@auth/mongodb-adapter`'s `MongoDBAdapter()` requires a `Promise<MongoClient>`, not a `Db`, so Task 3 consumes this export, not `getDb()`.

- [ ] **Step 1: Write the failing tests** using `mongodb-memory-server`:

```ts
test("getDb returns the same cached connection across calls", async () => {
  const db1 = await getDb();
  const db2 = await getDb();
  expect(db1).toBe(db2);
});

test("clientPromise resolves to the client backing getDb", async () => {
  const client = await clientPromise;
  const db = await getDb();
  expect(db.client).toBe(client);
});
```

(Point `MONGODB_URI` at the in-memory server's URI in `beforeAll`.)

- [ ] **Step 2: Run tests to verify they fail**
- [ ] **Step 3: Implement `lib/mongodb.ts`** — create one `MongoClient`, cache it (and the resulting `Db`) on `globalThis` (standard Next.js dev-reload-safe pattern), reading `MONGODB_URI` from `process.env` and throwing a clear error if it's missing; export `clientPromise: Promise<MongoClient>` for the cached client and `getDb(): Promise<Db>` derived from the same cached client
- [ ] **Step 4: Run tests to verify they pass**
- [ ] **Step 5: Commit**

---

### Task 3: Auth.js Config (Google Sign-In)

**Files:**
- Create: `lib/auth.ts`, `app/api/auth/[...nextauth]/route.ts`, `middleware.ts`
- Test: `tests/lib/auth.test.ts`, `tests/middleware.test.ts`

**Interfaces:**
- Consumes: `clientPromise` from Task 2 (passed into `MongoDBAdapter`) — not `getDb()`, since the adapter requires a raw `Promise<MongoClient>`.
- Produces: `auth()`, `signIn`, `signOut`, `handlers` exported from `lib/auth.ts` — used by API routes (to read the session) and by UI components (to trigger sign-in/out).
- **Ruling (pre-flight):** session strategy is `"jwt"`, not `"database"`. Middleware (Step 8) must stay runnable on the Edge runtime per the plan's Global Constraints (only Mongo-touching API routes are pinned to Node); a database-session lookup in middleware would force the `mongodb` driver into Edge, which it doesn't support. JWT sessions carry the email claim middleware needs without a DB round-trip. The `MongoDBAdapter` is still configured — it persists the Google-linked user/account records on sign-in — but is not consulted for session reads.

- [ ] **Step 1: Write the failing test** asserting the exported config: provider list contains one provider with `id === "google"`, and `session.strategy === "jwt"`

```ts
test("auth config uses Google provider and jwt sessions", () => {
  expect(authConfig.providers.some(p => p.id === "google")).toBe(true);
  expect(authConfig.session?.strategy).toBe("jwt");
});
```

- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement `lib/auth.ts`** exporting `{ handlers, auth, signIn, signOut }` from `NextAuth({...})`: `GoogleProvider` using `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`, `adapter: MongoDBAdapter(clientPromise)`, `session: { strategy: "jwt" }`, a `jwt` callback that copies `user.email`/`token.email` through, and a `session` callback that copies `token.email` onto `session.user.email`
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Wire route handler** — `app/api/auth/[...nextauth]/route.ts` re-exports `{ GET, POST } = handlers`
- [ ] **Step 6: Write the failing middleware test**: unauthenticated request to `/dashboard` is redirected to `/signin`; request to `/api/health` passes through unmodified

```ts
test("redirects unauthenticated dashboard request to /signin", async () => {
  const res = await middleware(mockRequest("/dashboard", { session: null }));
  expect(res.status).toBe(307);
  expect(res.headers.get("location")).toContain("/signin");
});
```

- [ ] **Step 7: Run test to verify it fails**
- [ ] **Step 8: Implement `middleware.ts`** wrapping `auth` (Auth.js middleware helper), matcher `["/dashboard/:path*", "/groups/:path*"]`, redirecting to `/signin` when no session
- [ ] **Step 9: Run tests to verify they pass**
- [ ] **Step 10: Commit**

---

### Task 4: Validation Schemas

**Files:**
- Create: `lib/validation.ts`
- Test: `tests/lib/validation.test.ts`

**Interfaces:**
- Produces: `groupCreateSchema`, `memberAddSchema`, `expenseCreateSchema`, `settlementCreateSchema` (all `zod` schemas) — consumed by every API route task (10–11) for input parsing.
- `groupCreateSchema` shape: `{ name: string (1-100 chars) }`
- `memberAddSchema` shape: `{ email: string (valid email) }`
- `expenseCreateSchema` shape: `{ description: string (1-200 chars), amountCents: int > 0, splitType: "equal" | "custom", participantEmails: string[] (≥1, valid emails), customShares?: Record<email, int> }`
- `settlementCreateSchema` shape: `{ fromEmail: string, toEmail: string, amountCents: int > 0 }`

- [ ] **Step 1: Write failing tests** covering: valid equal-split expense passes; custom split whose `customShares` values don't sum to `amountCents` fails; negative/zero `amountCents` fails; invalid email in `participantEmails` fails; valid group/member/settlement payloads pass; malformed email in `memberAddSchema` fails
- [ ] **Step 2: Run tests to verify they fail**
- [ ] **Step 3: Implement the four schemas in `lib/validation.ts`**, with a `.refine()` on `expenseCreateSchema` enforcing `splitType === "custom"` implies `sum(customShares) === amountCents`
- [ ] **Step 4: Run tests to verify they pass**
- [ ] **Step 5: Commit**

---

### Task 5: Balance Calculation (Pure Functions)

**Files:**
- Create: `lib/balances.ts`
- Test: `tests/lib/balances.test.ts`

**Interfaces:**
- Produces: `calculateNetBalances(expenses: ExpenseRecord[], settlements: SettlementRecord[]): Record<string, number>` (cents, keyed by email, positive = is owed, negative = owes) and `simplifyDebts(net: Record<string, number>): { from: string; to: string; amountCents: number }[]`.
- `ExpenseRecord` shape consumed: `{ paidByEmail: string, amountCents: number, participantShares: Record<string, number> }` (already-resolved per-participant cents, equal or custom — resolution happens in Task 8).
- `SettlementRecord` shape consumed: `{ fromEmail: string, toEmail: string, amountCents: number }`.

- [ ] **Step 1: Write failing tests**:
  - Single equal-split expense of 1000 cents among 3 people → shares are `334, 333, 333` (sum exactly 1000), payer's net reflects what others owe them
  - A settlement of the exact owed amount zeroes out that pair's net balance
  - `simplifyDebts` on a 3-person cycle produces the minimum number of transactions and each `amountCents` is positive
  - Net balances across all emails always sum to 0 (rounding-safe)
- [ ] **Step 2: Run tests to verify they fail**
- [ ] **Step 3: Implement `calculateNetBalances`** — sum each expense's `paidByEmail` credit and each participant's debit from `participantShares`, then subtract settlements (`fromEmail` debit removed, `toEmail` credit removed)
- [ ] **Step 4: Implement `simplifyDebts`** — greedy: repeatedly match the largest creditor with the largest debtor until all nets are ~0
- [ ] **Step 5: Run tests to verify they pass**
- [ ] **Step 6: Commit**

---

### Task 6: Mongo-Backed Rate Limiter

**Files:**
- Create: `lib/rate-limit.ts`
- Test: `tests/lib/rate-limit.test.ts`

**Interfaces:**
- Consumes: `getDb()` from Task 2
- Produces: `checkRateLimit(db: Db, key: string, limit: number, windowMs: number): Promise<boolean>` (`true` = allowed, `false` = over limit) — consumed by every mutating API route (Tasks 10–11).

- [ ] **Step 1: Write failing tests** against `mongodb-memory-server`: N calls within the window and under `limit` all return `true`; the `(limit + 1)`th call in the same window returns `false`; after advancing time past `windowMs` (fake timers), a call returns `true` again
- [ ] **Step 2: Run tests to verify they fail**
- [ ] **Step 3: Implement `checkRateLimit`** — upsert a document `{ _id: key, windowStart: Date, count: number }` in a `rate_limits` collection; reset `count` to 1 if `now - windowStart > windowMs`, else `$inc` count and compare to `limit`; add a TTL index on `windowStart` so stale docs self-clean
- [ ] **Step 4: Run tests to verify they pass**
- [ ] **Step 5: Commit**

---

### Task 7: Group Data Access & Authorization Helpers

**Files:**
- Create: `lib/groups.ts`, `lib/auth-helpers.ts`
- Test: `tests/lib/groups.test.ts`, `tests/lib/auth-helpers.test.ts`

**Interfaces:**
- Consumes: `getDb()` from Task 2
- Produces: `createGroup(db, { name, ownerEmail }): Promise<GroupDoc>`, `getGroupsForEmail(db, email): Promise<GroupDoc[]>`, `getGroupById(db, id): Promise<GroupDoc | null>`, `addMemberByEmail(db, groupId, email): Promise<GroupDoc>`, `isMember(group: GroupDoc, email: string): boolean`.
- `GroupDoc` shape: `{ _id: ObjectId, name: string, ownerEmail: string, memberEmails: string[], createdAt: Date }`.
- `requireSessionEmail(session): string` (throws a typed `UnauthorizedError` if no session) and `assertGroupMember(group: GroupDoc | null, email: string): void` (throws a typed `ForbiddenError` if group is null or email isn't a member) — consumed by every API route in Tasks 10–11.

- [ ] **Step 1: Write failing tests**: `createGroup` includes the owner in `memberEmails`; `addMemberByEmail` with an already-present email leaves `memberEmails` unchanged (no duplicate) and doesn't throw; `getGroupsForEmail` only returns groups where the email is a member; `isMember` is case-sensitive-safe (lowercase comparison)
- [ ] **Step 2: Run tests to verify they fail**
- [ ] **Step 3: Implement `lib/groups.ts`** — Mongo `$addToSet` for `addMemberByEmail` (dedup for free), lowercase-normalize emails on write and read
- [ ] **Step 4: Write failing tests for `lib/auth-helpers.ts`**: `requireSessionEmail(null)` throws `UnauthorizedError`; `assertGroupMember(null, "a@x.com")` throws `ForbiddenError`; `assertGroupMember(group, "nonmember@x.com")` throws `ForbiddenError`; `assertGroupMember(group, memberEmail)` does not throw
- [ ] **Step 5: Run tests to verify they fail**
- [ ] **Step 6: Implement `lib/auth-helpers.ts`** with the two typed error classes and the two guard functions
- [ ] **Step 7: Run all tests to verify they pass**
- [ ] **Step 8: Commit**

---

### Task 8: Expense Data Access

**Files:**
- Create: `lib/expenses.ts`
- Test: `tests/lib/expenses.test.ts`

**Interfaces:**
- Consumes: `getDb()` (Task 2), `GroupDoc`/`isMember` (Task 7)
- Produces: `addExpense(db, group: GroupDoc, input: ExpenseCreateInput, createdByEmail: string): Promise<ExpenseDoc>`, `listExpensesForGroup(db, groupId): Promise<ExpenseDoc[]>`.
- `ExpenseCreateInput` is the parsed output of `expenseCreateSchema` (Task 4): `{ description, amountCents, splitType, participantEmails, customShares? }`.
- `ExpenseDoc` shape: `{ _id, groupId, description, amountCents, paidByEmail, participantShares: Record<string, number>, createdByEmail, createdAt }` — `participantShares` matches the shape `calculateNetBalances` (Task 5) consumes.

- [ ] **Step 1: Write failing tests**: `addExpense` with `splitType: "equal"` and 3 participants over 1000 cents produces `participantShares` summing to exactly 1000 with the remainder distributed (e.g. `334/333/333`); `addExpense` throws if any `participantEmails` entry isn't in `group.memberEmails`; `addExpense` with `splitType: "custom"` stores `customShares` verbatim as `participantShares`; `listExpensesForGroup` returns only that group's expenses, newest first
- [ ] **Step 2: Run tests to verify they fail**
- [ ] **Step 3: Implement `lib/expenses.ts`** — equal split: `Math.floor(amountCents / n)` per participant plus the leftover cents distributed to the first `amountCents % n` participants (by array order) so the sum is exact
- [ ] **Step 4: Run tests to verify they pass**
- [ ] **Step 5: Commit**

---

### Task 9: Settlement Data Access

**Files:**
- Create: `lib/settlements.ts`
- Test: `tests/lib/settlements.test.ts`

**Interfaces:**
- Consumes: `getDb()` (Task 2), `GroupDoc`/`isMember` (Task 7)
- Produces: `addSettlement(db, group: GroupDoc, input: SettlementCreateInput, createdByEmail: string): Promise<SettlementDoc>`, `listSettlementsForGroup(db, groupId): Promise<SettlementDoc[]>`.
- `SettlementDoc` shape: `{ _id, groupId, fromEmail, toEmail, amountCents, createdByEmail, createdAt }` — matches `SettlementRecord` from Task 5.

- [ ] **Step 1: Write failing tests**: `addSettlement` throws if `fromEmail` or `toEmail` isn't a group member; throws if `fromEmail === toEmail`; persists and `listSettlementsForGroup` returns it newest-first
- [ ] **Step 2: Run tests to verify they fail**
- [ ] **Step 3: Implement `lib/settlements.ts`**
- [ ] **Step 4: Run tests to verify they pass**
- [ ] **Step 5: Commit**

---

### Task 10: Groups API Routes

**Files:**
- Create: `app/api/groups/route.ts`, `app/api/groups/[id]/route.ts`
- Test: `tests/api/groups.test.ts`

**Interfaces:**
- Consumes: `auth()` (Task 3), `createGroup`/`getGroupsForEmail`/`getGroupById`/`assertGroupMember`/`requireSessionEmail` (Tasks 7), `groupCreateSchema` (Task 4), `checkRateLimit` (Task 6), `listExpensesForGroup` (Task 8), `listSettlementsForGroup` (Task 9), `calculateNetBalances`/`simplifyDebts` (Task 5)
- Produces: `GET`/`POST` on `/api/groups`, `GET` on `/api/groups/[id]` — consumed by the UI tasks (13, 14)

- [ ] **Step 1: Write failing tests** (mock `auth()` to return a session, call exported handlers directly with a `Request`): `POST /api/groups` without a session → 401; `POST /api/groups` with valid body → 201 and group includes caller as member; `GET /api/groups` → only groups the session email belongs to; `GET /api/groups/[id]` for a non-member → 403; `GET /api/groups/[id]` for a member → 200 with `{ group, expenses, settlements, balances, simplifiedDebts }`
- [ ] **Step 2: Run tests to verify they fail**
- [ ] **Step 3: Implement `app/api/groups/route.ts`** (`POST` validates with `groupCreateSchema`, rate-limits by `session.email` + route key via `checkRateLimit`, calls `createGroup`; `GET` calls `getGroupsForEmail`)
- [ ] **Step 4: Implement `app/api/groups/[id]/route.ts`** (`GET` loads group, asserts membership, loads expenses+settlements, computes balances via Task 5, returns combined payload)
- [ ] **Step 5: Run tests to verify they pass**
- [ ] **Step 6: Commit**

---

### Task 11: Members / Expenses / Settlements API Routes

**Files:**
- Create: `app/api/groups/[id]/members/route.ts`, `app/api/groups/[id]/expenses/route.ts`, `app/api/groups/[id]/settlements/route.ts`
- Test: `tests/api/members.test.ts`, `tests/api/expenses.test.ts`, `tests/api/settlements.test.ts`

**Interfaces:**
- Consumes: everything from Tasks 3–9 as in Task 10
- Produces: `POST` on each of the three routes — consumed by the group-detail UI (Task 14)

- [ ] **Step 1: Write failing tests**: member-add — non-member caller → 403; valid call adds the email (and re-adding is a no-op, not an error, per Review Focus); expense-add — participant not in group → 400; custom split not summing to total → 400; valid equal split → 201 with exact-cent shares; settlement-add — non-member `fromEmail`/`toEmail` → 400; valid → 201; **rate limiting** — a client issuing requests over the configured per-minute threshold to any of these routes → 429
- [ ] **Step 2: Run tests to verify they fail**
- [ ] **Step 3: Implement the three route files**, each: `auth()` → `requireSessionEmail`, `checkRateLimit`, `assertGroupMember` for the caller, `zod` parse with the matching schema (Task 4), delegate to the matching data-access function (Tasks 7–9)
- [ ] **Step 4: Run tests to verify they pass**
- [ ] **Step 5: Commit**

---

### Task 12: Sign-In Page & Session Provider

**Files:**
- Create: `app/signin/page.tsx`, `app/providers.tsx`
- Modify: `app/layout.tsx` (wrap children in `SessionProvider` from `app/providers.tsx`)
- Test: `tests/components/signin.test.tsx`

**Interfaces:**
- Consumes: `signIn` from `lib/auth.ts` (Task 3) via a client-side `"use client"` wrapper (Auth.js exposes a client `signIn` from `next-auth/react`)

- [ ] **Step 1: Write failing test**: rendering the sign-in page shows a "Sign in with Google" button; clicking it calls `signIn("google")`
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement `app/providers.tsx`** (client component wrapping `SessionProvider`) and `app/signin/page.tsx` (button calling `signIn("google")` from `next-auth/react`), wire `app/layout.tsx` to use `Providers`
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

---

### Task 13: Dashboard UI (List & Create Groups)

**Files:**
- Create: `app/dashboard/page.tsx`, `app/dashboard/GroupList.tsx`, `app/dashboard/CreateGroupForm.tsx`
- Test: `tests/components/dashboard.test.tsx`

**Interfaces:**
- Consumes: `GET`/`POST /api/groups` (Task 10) via `fetch`
- Produces: a link per group to `/groups/[id]` — consumed as the navigation entry point to Task 14's page

- [ ] **Step 1: Write failing tests**: `GroupList` renders a link per group name; `CreateGroupForm` submit calls `fetch("/api/groups", { method: "POST", ... })` with the entered name and, on success, triggers a provided `onCreated` callback
- [ ] **Step 2: Run tests to verify they fail**
- [ ] **Step 3: Implement the three files** — `page.tsx` is a server component fetching the session and the group list server-side (or via a client fetch in `GroupList`, implementer's choice given the test's interface); `CreateGroupForm` is a client component
- [ ] **Step 4: Run tests to verify they pass**
- [ ] **Step 5: Commit**

---

### Task 14: Group Detail UI (Members, Expenses, Balances, Settle Up)

**Files:**
- Create: `app/groups/[id]/page.tsx`, `app/groups/[id]/MembersPanel.tsx`, `app/groups/[id]/AddExpenseForm.tsx`, `app/groups/[id]/BalancesPanel.tsx`, `app/groups/[id]/SettleUpForm.tsx`
- Test: `tests/components/group-detail.test.tsx`

**Interfaces:**
- Consumes: `GET /api/groups/[id]` (Task 10), `POST` members/expenses/settlements routes (Task 11)

- [ ] **Step 1: Write failing tests**: `MembersPanel` add-member form submit posts the entered email to `/api/groups/[id]/members`; `AddExpenseForm` toggling to "custom" split shows a per-participant amount input, and submit posts the right `splitType`/`customShares` shape; `BalancesPanel` renders each simplified debt as "X owes Y $amount"; `SettleUpForm` submit posts `{ fromEmail, toEmail, amountCents }`
- [ ] **Step 2: Run tests to verify they fail**
- [ ] **Step 3: Implement the five files**
- [ ] **Step 4: Run tests to verify they pass**
- [ ] **Step 5: Commit**

---

### Task 15: Setup Instructions & Deployment Docs

**Files:**
- Create: `SETUP.md`, `README.md`

**Interfaces:**
- None (documentation only).

- [ ] **Step 1: Write `SETUP.md`** with a numbered section for generating each credential: (a) Google OAuth client — Google Cloud Console project, OAuth consent screen, Web application client, authorized redirect URI `https://<your-domain>/api/auth/callback/google` (and the `localhost:3000` equivalent for local dev), where `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` come from; (b) MongoDB Atlas — create a free cluster, create a database user, network access (allow Vercel's egress or 0.0.0.0/0 with a strong password), copy the `mongodb+srv://...` connection string into `MONGODB_URI`; (c) generating `AUTH_SECRET` via `npx auth secret` or `openssl rand -base64 32`
- [ ] **Step 2: Verify `SETUP.md` has a section for each of: Google OAuth client creation, MongoDB Atlas cluster + connection string, `AUTH_SECRET` generation, and setting all four env vars in the Vercel dashboard** (manual checklist review, no automated test)
- [ ] **Step 3: Write `README.md`** — what the app does, local dev (`npm install`, `.env.local` from `.env.example`, `npm run dev`), running tests (`npm test`), and one-paragraph "Deploy to Vercel" (import the git repo, set the four env vars, deploy)
- [ ] **Step 4: Commit**

---

## Final Integration Check

- [ ] Run the full test suite (`npm test`) and confirm every task's tests still pass together
- [ ] Run `npm run build` to confirm the production build succeeds (catches type errors and route misconfigurations the unit tests don't)
