import NextAuth from "next-auth";
import { MongoDBAdapter } from "@auth/mongodb-adapter";

import { clientPromise } from "@/lib/mongodb";
import { authConfig } from "@/lib/auth.config";

export { authConfig };

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: MongoDBAdapter(clientPromise),
});
