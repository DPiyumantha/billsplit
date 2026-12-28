import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";

// Edge-safe slice of the Auth.js config: no adapter here, so this file never
// pulls the `mongodb` driver (Node-only APIs) into anything that imports it.
// middleware.ts imports this directly to decode the JWT session on the Edge
// runtime. lib/auth.ts spreads this config and adds the MongoDBAdapter for
// everywhere else (route handlers, server components).
export const authConfig: NextAuthConfig = {
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
  ],
  session: { strategy: "jwt" },
  // Vercel sets this automatically; required when self-hosting behind a
  // reverse proxy (e.g. Docker/Node) so Auth.js trusts the forwarded host
  // instead of throwing UntrustedHost.
  trustHost: true,
  callbacks: {
    async jwt({ token, user }) {
      if (user?.email) {
        token.email = user.email;
      }
      return token;
    },
    async session({ session, token }) {
      if (token.email && session.user) {
        session.user.email = token.email;
      }
      return session;
    },
  },
};
