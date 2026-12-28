import { expect, test } from "vitest";
import { ObjectId } from "mongodb";
import {
  assertGroupMember,
  requireSessionEmail,
  UnauthorizedError,
  ForbiddenError,
} from "@/lib/auth-helpers";
import type { GroupDoc } from "@/lib/groups";

function makeGroup(memberEmails: string[]): GroupDoc {
  return {
    _id: new ObjectId(),
    name: "Trip",
    ownerEmail: memberEmails[0],
    memberEmails,
    createdAt: new Date(),
  };
}

test("requireSessionEmail(null) throws UnauthorizedError", () => {
  expect(() => requireSessionEmail(null)).toThrow(UnauthorizedError);
});

test("requireSessionEmail throws UnauthorizedError when session has no email", () => {
  expect(() => requireSessionEmail({ user: {} })).toThrow(UnauthorizedError);
  expect(() => requireSessionEmail({ user: { email: null } })).toThrow(UnauthorizedError);
});

test("requireSessionEmail returns the email when present", () => {
  expect(requireSessionEmail({ user: { email: "a@x.com" } })).toBe("a@x.com");
});

test("assertGroupMember(null, email) throws ForbiddenError", () => {
  expect(() => assertGroupMember(null, "a@x.com")).toThrow(ForbiddenError);
});

test("assertGroupMember throws ForbiddenError when the email isn't a member", () => {
  const group = makeGroup(["a@x.com", "b@x.com"]);
  expect(() => assertGroupMember(group, "nonmember@x.com")).toThrow(ForbiddenError);
});

test("assertGroupMember does not throw when the email IS a member", () => {
  const group = makeGroup(["a@x.com", "b@x.com"]);
  expect(() => assertGroupMember(group, "a@x.com")).not.toThrow();
});

test("UnauthorizedError and ForbiddenError are distinguishable Error subclasses", () => {
  const unauthorized = new UnauthorizedError();
  const forbidden = new ForbiddenError();

  expect(unauthorized).toBeInstanceOf(Error);
  expect(forbidden).toBeInstanceOf(Error);
  expect(unauthorized.name).toBe("UnauthorizedError");
  expect(forbidden.name).toBe("ForbiddenError");
  expect(unauthorized.stack).toBeDefined();
});
