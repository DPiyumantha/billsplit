import { Db, ObjectId } from "mongodb";
import type { z } from "zod";
import { normalizeEmail, type GroupDoc } from "@/lib/groups";
import { assertMember, NotGroupMemberError } from "@/lib/errors";
import type { expenseCreateSchema } from "@/lib/validation";

export { NotGroupMemberError };

export class InvalidSplitError extends Error {
  constructor(message = "participantShares do not sum to amountCents") {
    super(message);
    this.name = "InvalidSplitError";
  }
}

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
  // Dedupe by normalized email first so a duplicate input entry (e.g. the
  // same person listed twice with different casing) doesn't change the
  // per-person amount or get counted twice.
  const uniqueEmails = [...new Set(participantEmails.map(normalizeEmail))];
  const n = uniqueEmails.length;
  const base = Math.floor(amountCents / n);
  const remainder = amountCents % n;
  const shares: Record<string, number> = {};
  uniqueEmails.forEach((email, index) => {
    shares[email] = base + (index < remainder ? 1 : 0);
  });
  return shares;
}

function normalizeShareKeys(shares: Record<string, number>): Record<string, number> {
  // Add amounts for colliding normalized keys instead of letting the later
  // entry silently overwrite the earlier one (e.g. "bob@x.com" and
  // "Bob@x.com" both present in the raw input).
  const normalized: Record<string, number> = {};
  for (const [email, amount] of Object.entries(shares)) {
    const key = normalizeEmail(email);
    normalized[key] = (normalized[key] ?? 0) + amount;
  }
  return normalized;
}

export async function addExpense(
  db: Db,
  group: GroupDoc,
  input: ExpenseCreateInput,
  createdByEmail: string,
): Promise<ExpenseDoc> {
  const paidByEmail = normalizeEmail(input.paidByEmail ?? createdByEmail);

  assertMember(group, createdByEmail);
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

  const sharesTotal = Object.values(participantShares).reduce((a, b) => a + b, 0);
  if (sharesTotal !== input.amountCents) {
    throw new InvalidSplitError();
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
