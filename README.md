# billsplit

A Splitwise-style bill-splitting app for friends. Sign in with Google, create groups by inviting people via email, log expenses with equal or custom splits, and see simplified settle-up balances showing who owes whom.

## Local development

```bash
npm install
cp .env.example .env.local
```

Fill in the five values in `.env.local` (`MONGODB_URI`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `AUTH_SECRET`, `AUTH_URL`) — see [SETUP.md](./SETUP.md) for how to generate each one.

```bash
npm run dev
```

## Running tests

```bash
npm test
```

The test suite runs against a real in-memory MongoDB instance via `mongodb-memory-server`. No external database, API keys, or secrets are needed to run it.

## Deploy to Vercel

Import this git repository into Vercel, then set the five environment variables listed above in the project's **Settings → Environment Variables** (see [SETUP.md](./SETUP.md) for where each value comes from), and deploy. Note that Google's OAuth client needs its authorized redirect URI to include your real production domain (`https://<your-vercel-domain>/api/auth/callback/google`) — since you may not know that domain until after a first deploy, a common flow is to deploy once, then add the resulting domain to the Google OAuth client's redirect URIs and to `AUTH_URL`, and redeploy (or just retry sign-in) once both are set.

## Security notes

This app was built with security and abuse-resistance in mind from the start. Honestly, for a non-expert audience, here's what that means in practice:

- **Rate limiting:** every mutating API route is rate-limited per signed-in user (30 requests per 60 seconds), backed by MongoDB.
- **Authentication:** sign-in is handled by Google OAuth via Auth.js, using JWT sessions. This app never stores passwords.
- **Authorization:** every group action checks that the caller is actually a member of that group (matched by normalized email) before allowing it.
- **Money handling:** all amounts are stored and computed as whole integer cents, never floating-point dollars, to avoid rounding bugs in splits and balances.
- **DDoS posture:** Vercel's platform provides baseline edge-level protection against volumetric attacks on the free/hobby tier, and this app's own per-user rate limiting protects signed-in endpoints from abuse by a single account. There is no dedicated WAF or bot-mitigation layer beyond what Vercel includes by default. This is adequate for a small app used by a friend group, not a substitute for a paid security product at larger scale.
- **Known dependency risk:** there's a currently-unresolved issue with the MongoDB driver version this project's auth adapter depends on — see the "Known dependency risk" note at the bottom of [SETUP.md](./SETUP.md) for details.
