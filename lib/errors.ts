import { isMember, type GroupDoc } from "@/lib/groups";

export class NotGroupMemberError extends Error {
  constructor(message = "Not a group member") {
    super(message);
    this.name = "NotGroupMemberError";
  }
}

export function assertMember(group: GroupDoc, email: string): void {
  if (!isMember(group, email)) {
    throw new NotGroupMemberError(`${email} is not a member of this group`);
  }
}
