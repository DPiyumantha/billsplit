import NextAuth from "next-auth";
import { MongoDBAdapter } from "@auth/mongodb-adapter";

import { getClientPromise } from "@/lib/mongodb";
import { authConfig } from "@/lib/auth.config";

export { authConfig };

// Pass a getter, not a resolved promise: @auth/mongodb-adapter calls this on
// every operation (see its own typings), so a connection that fails once
// retries on the next sign-in instead of caching that one rejection for the
// life of the process — same reasoning as lib/mongodb.ts's getDb().
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: MongoDBAdapter(getClientPromise),
});
