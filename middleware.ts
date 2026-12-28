import NextAuth from "next-auth";
import { NextResponse } from "next/server";

import { authConfig } from "@/lib/auth.config";

// Built from the edge-safe config directly (not from @/lib/auth), so the
// Edge Middleware bundle never pulls in the MongoDBAdapter / `mongodb`
// driver — see lib/auth.config.ts.
const { auth } = NextAuth(authConfig);

export const middleware = auth((req) => {
  const { pathname } = req.nextUrl;
  const isProtected =
    pathname.startsWith("/dashboard") || pathname.startsWith("/groups");

  if (isProtected && !req.auth) {
    return NextResponse.redirect(new URL("/signin", req.nextUrl.origin));
  }
});

export const config = {
  matcher: ["/dashboard/:path*", "/groups/:path*"],
};
