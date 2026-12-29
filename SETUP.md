# Setup: generating credentials

billsplit needs five environment variables to run: `MONGODB_URI`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `AUTH_SECRET`, and `AUTH_URL`. This guide walks through generating each one. See `.env.example` for the exact variable names expected in `.env.local`.

## 1. Google OAuth client

1. Go to the [Google Cloud Console](https://console.cloud.google.com/) and create a new project (or select an existing one).
2. In the left sidebar, open **APIs & Services → OAuth consent screen**.
   - User type **External** is fine for a personal app used by you and your friends.
   - You can leave the app in **Testing** mode and add your own Google account (and your friends' accounts) as test users — this avoids Google's app-verification review entirely, as long as the people using it are all added as test users. If you want anyone to be able to sign in without being added individually, you'll need to publish the app, which may trigger Google's verification process depending on the scopes requested.
3. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**.
   - Application type: **Web application**.
   - Under **Authorized redirect URIs**, add both of the following (you only need one OAuth client — add both URIs to it, you don't need separate clients for dev and production):
     - `http://localhost:3000/api/auth/callback/google` (local development)
     - `https://<your-vercel-domain>/api/auth/callback/google` (production — fill in your real Vercel domain once you have one)
4. Click **Create**. Copy the generated **Client ID** and **Client Secret** into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

## 2. MongoDB Atlas

1. Create a free account at [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) and create a cluster. The **M0 free tier** is plenty for this app's scale.
2. Go to **Database Access** and create a database user. Use a strong, randomly generated password (a password manager's generator, or `openssl rand -base64 24`) — not something reused from elsewhere. This password is effectively your only defense once network access is opened up (see below), so it needs to be genuinely strong.
3. Go to **Network Access** and add an IP allowlist entry.
   - **The honest tradeoff:** Vercel's serverless functions don't have static outbound IP addresses on the standard plan, so you can't just allowlist "Vercel's IPs." Your practical options are:
     - Allow `0.0.0.0/0` (any IP can attempt to connect) and rely entirely on the database username/password as the gate, or
     - Use MongoDB Atlas's Vercel integration, or a fixed-IP proxy/VPC peering setup, if you want actual network-level restriction.
   - **Recommendation for a small personal app:** allow `0.0.0.0/0` with the long, randomly generated password from step 2. This trades network-level restriction for username/password as the sole gate — which is why that password has to be strong and not reused.
4. Go to **Connect → Drivers**, copy the provided `mongodb+srv://...` connection string, and substitute in your real username and password. Paste the result into `MONGODB_URI`.

## 3. `AUTH_SECRET`

Generate a random secret using one of:

- `npx auth secret` — run from the project directory; this writes the value directly into `.env.local` for you.
- `openssl rand -base64 32` — copy the output and paste it into `AUTH_SECRET` manually.

## 4. Setting environment variables in Vercel

In your Vercel project, go to **Settings → Environment Variables** and add all five variables:

- `MONGODB_URI`
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `AUTH_SECRET`
- `AUTH_URL`

Add them for both the **Production** and **Preview/Development** environments as appropriate (the same MongoDB cluster and Google OAuth client can typically be reused across environments for a small personal project).

For `AUTH_URL` in production, the value should be the real `https://<your-vercel-domain>` — which you may not know until after your first deploy. A common flow is: deploy once to learn your assigned domain, then set `AUTH_URL` to that domain and redeploy. Alternatively, Vercel automatically provides a `VERCEL_URL` environment variable containing the current deployment's domain; if you'd rather not hardcode `AUTH_URL`, you can adapt your Auth.js config to fall back to `https://${process.env.VERCEL_URL}` when `AUTH_URL` isn't set, though using an explicit `AUTH_URL` pointed at your stable production domain is simpler to reason about.

---

## Known dependency risk (unresolved as of this writing)

This project's auth adapter, `@auth/mongodb-adapter`, requires the `mongodb` Node.js driver at v6.x. As of this writing, that v6.x driver line has two unpatched critical CVEs — GHSA-qmhq-mh7j-xr7c and GHSA-c5cf-gf4q-92vj — per `npm audit`'s advisory data, both fixed specifically in `mongodb` `7.9.0` (not any `7.x`). The first advisory concerns SRV-record connection strings — the exact `mongodb+srv://` format Atlas gives you in step 2 above. The second, GHSA-c5cf-gf4q-92vj, concerns OIDC-based database authentication; this app's Mongo connection uses a plain username/password via `MONGODB_URI`, not OIDC, so that specific CVE's practical relevance here is lower than the first. The patched driver (`7.9.0`+) is not yet supported by the current `@auth/mongodb-adapter` release, so upgrading the driver alone isn't an option without breaking the adapter.

This is a real, structural supply-chain risk in the current dependency tree — not a sign of negligent code in this app. It's worth knowing about rather than discovering later. Periodically check for a release of `@auth/mongodb-adapter` that supports `mongodb` `7.9.0`+, and upgrade both packages together when one ships.
