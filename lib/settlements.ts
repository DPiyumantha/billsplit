import { Db, ObjectId } from "mongodb";
import type { z } from "zod";
import { normalizeEmail, type GroupDoc } from "@/lib/groups";
import { assertMember, NotGroupMemberError } from "@/lib/errors";
import type { settlementCreateSchema } from "@/lib/validation";

export { NotGroupMemberError };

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

export class SelfSettlementError extends Error {
  constructor(message = "Cannot settle up with yourself") {
    super(message);
    this.name = "SelfSettlementError";
  }
}

function settlements(db: Db) {
  return db.collection<SettlementDoc>("settlements");
}

export async function addSettlement(
  db: Db,
  group: GroupDoc,
  input: SettlementCreateInput,
  createdByEmail: string,
): Promise<SettlementDoc> {
  assertMember(group, input.fromEmail);
  assertMember(group, input.toEmail);

  const fromEmail = normalizeEmail(input.fromEmail);
  const toEmail = normalizeEmail(input.toEmail);

  if (fromEmail === toEmail) {
    throw new SelfSettlementError();
  }

  const settlement: SettlementDoc = {
    _id: new ObjectId(),
    groupId: group._id,
    fromEmail,
    toEmail,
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
