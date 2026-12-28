import { Db, ObjectId } from "mongodb";
import type { z } from "zod";
import { normalizeEmail, type GroupDoc } from "@/lib/groups";
import { assertMember, NotGroupMemberError } from "@/lib/errors";
import type { expenseCreateSchema } from "@/lib/validation";

export { NotGroupMemberError };

export type ExpenseCreateInput = z.infer<typeof expenseCreateSchema>;

export type ExpenseDoc = {
  _id: ObjectId;
  groupId: ObjectId;
  description: string;
  amountCents: number;
  paidByEmail: string;
  participantShares: Record<string, number>;
  createdByEmail: string;
  createdAt: Date;
};

function expenses(db: Db) {
  return db.collection<ExpenseDoc>("expenses");
}

function calculateEqualShares(amountCents: number, participantEmails: string[]): Record<string, number> {
  const n = participantEmails.length;
  const base = Math.floor(amountCents / n);
  const remainder = amountCents % n;
  const shares: Record<string, number> = {};
  participantEmails.forEach((email, index) => {
    shares[normalizeEmail(email)] = base + (index < remainder ? 1 : 0);
  });
  return shares;
}

function normalizeShareKeys(shares: Record<string, number>): Record<string, number> {
  const normalized: Record<string, number> = {};
  for (const [email, amount] of Object.entries(shares)) {
    normalized[normalizeEmail(email)] = amount;
  }
  return normalized;
}

export async function addExpense(
  db: Db,
  group: GroupDoc,
  input: ExpenseCreateInput,
  createdByEmail: string,
): Promise<ExpenseDoc> {
  const paidByEmail = normalizeEmail(createdByEmail);

  assertMember(group, paidByEmail);
  for (const email of input.participantEmails) {
    assertMember(group, email);
  }

  const participantShares =
    input.splitType === "equal"
      ? calculateEqualShares(input.amountCents, input.participantEmails)
      : normalizeShareKeys(input.customShares ?? {});

  if (input.splitType === "custom") {
    for (const email of Object.keys(participantShares)) {
      assertMember(group, email);
    }
  }

  const expense: ExpenseDoc = {
    _id: new ObjectId(),
    groupId: group._id,
    description: input.description,
    amountCents: input.amountCents,
    paidByEmail,
    participantShares,
    createdByEmail,
    createdAt: new Date(),
  };

  await expenses(db).insertOne(expense);
  return expense;
}

export async function listExpensesForGroup(
  db: Db,
  groupId: string | ObjectId,
): Promise<ExpenseDoc[]> {
  const objectId = typeof groupId === "string" ? new ObjectId(groupId) : groupId;
  return expenses(db)
    .find({ groupId: objectId })
    .sort({ createdAt: -1 })
    .toArray();
}
