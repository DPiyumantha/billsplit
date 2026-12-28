// @vitest-environment node
import { beforeAll, expect, test } from "vitest";
import { NextRequest } from "next/server";

// middleware.ts is built from lib/auth.config.ts (no MongoDBAdapter), so
// this test never touches Mongo — that's the point of the edge-safe split.
let middleware: (req: NextRequest) => Promise<Response | undefined>;

function mockRequest(path: string): NextRequest {
  return new NextRequest(new URL(path, "http://localhost:3000"));
}

beforeAll(async () => {
  process.env.AUTH_SECRET = "test-secret";
  process.env.GOOGLE_CLIENT_ID = "test-client-id";
  process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
  const mod = await import("@/middleware");
  // The real export's type requires the Next.js-supplied `NextFetchEvent` as
  // a second argument; this suite invokes the handler directly without one.
  middleware = mod.middleware as unknown as typeof middleware;
});

test("redirects unauthenticated dashboard request to /signin", async () => {
  const res = await middleware(mockRequest("/dashboard"));
  expect(res?.status).toBe(307);
  expect(res?.headers.get("location")).toContain("/signin");
});

test("redirects unauthenticated groups request to /signin", async () => {
  const res = await middleware(mockRequest("/groups"));
  expect(res?.status).toBe(307);
  expect(res?.headers.get("location")).toContain("/signin");
});

test("lets /api/health pass through unmodified", async () => {
  const res = await middleware(mockRequest("/api/health"));
  expect(res?.status).toBe(200);
});
