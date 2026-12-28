import { Db, ObjectId } from "mongodb";
import type { z } from "zod";
import { isMember, type GroupDoc } from "@/lib/groups";
import type { settlementCreateSchema } from "@/lib/validation";

export type SettlementCreateInput = z.infer<typeof settlementCreateSchema>;

export type SettlementDoc = {
  _id: ObjectId;
  groupId: ObjectId;
  fromEmail: string;
  toEmail: string;
  amountCents: number;
  createdByEmail: string;
  createdAt: Date;
};

export class NotGroupMemberError extends Error {
  constructor(message = "Not a group member") {
    super(message);
    this.name = "NotGroupMemberError";
  }
}

export class SelfSettlementError extends Error {
  constructor(message = "Cannot settle up with yourself") {
    super(message);
    this.name = "SelfSettlementError";
  }
}

function settlements(db: Db) {
  return db.collection<SettlementDoc>("settlements");
}

function assertMember(group: GroupDoc, email: string): void {
  if (!isMember(group, email)) {
    throw new NotGroupMemberError(`${email} is not a member of this group`);
  }
}

export async function addSettlement(
  db: Db,
  group: GroupDoc,
  input: SettlementCreateInput,
  createdByEmail: string,
): Promise<SettlementDoc> {
  assertMember(group, input.fromEmail);
  assertMember(group, input.toEmail);

  if (input.fromEmail.toLowerCase() === input.toEmail.toLowerCase()) {
    throw new SelfSettlementError();
  }

  const settlement: SettlementDoc = {
    _id: new ObjectId(),
    groupId: group._id,
    fromEmail: input.fromEmail,
    toEmail: input.toEmail,
    amountCents: input.amountCents,
    createdByEmail,
    createdAt: new Date(),
  };

  await settlements(db).insertOne(settlement);
  return settlement;
}

export async function listSettlementsForGroup(
  db: Db,
  groupId: string | ObjectId,
): Promise<SettlementDoc[]> {
  if (typeof groupId === "string" && !ObjectId.isValid(groupId)) {
    return [];
  }
  const objectId = typeof groupId === "string" ? new ObjectId(groupId) : groupId;
  return settlements(db)
    .find({ groupId: objectId })
    .sort({ createdAt: -1 })
    .toArray();
}
