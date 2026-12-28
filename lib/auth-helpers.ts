import type { GroupDoc } from "@/lib/groups";
import { isMember } from "@/lib/groups";

export type Session = { user?: { email?: string | null } } | null;

export class UnauthorizedError extends Error {
  constructor(message = "Unauthorized") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  constructor(message = "Forbidden") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export function requireSessionEmail(session: Session): string {
  const email = session?.user?.email;
  if (!email) {
    throw new UnauthorizedError();
  }
  return email;
}

export function assertGroupMember(group: GroupDoc | null, email: string): void {
  if (!group || !isMember(group, email)) {
    throw new ForbiddenError();
  }
}
