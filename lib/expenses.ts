import { Db, ObjectId } from "mongodb";
import type { z } from "zod";
import { addMemberByEmail, normalizeEmail, type GroupDoc } from "@/lib/groups";
import { assertMember, NotGroupMemberError } from "@/lib/errors";
import type { expenseCreateSchema } from "@/lib/validation";

export { NotGroupMemberError };

export class InvalidSplitError extends Error {
  constructor(message = "participantShares do not sum to amountCents") {
    super(message);
    this.name = "InvalidSplitError";
  }
}

export class ExpenseNotFoundError extends Error {
  constructor(message = "Expense not found") {
    super(message);
    this.name = "ExpenseNotFoundError";
  }
}

export class CustomSplitError extends Error {
  constructor(description: string) {
    super(`"${description}" has a custom split. Edit it to set the new member's amount.`);
    this.name = "CustomSplitError";
  }
}

export class ExpenseConflictError extends Error {
  constructor(description: string) {
    super(`"${description}" was changed by someone else just now. Try again.`);
    this.name = "ExpenseConflictError";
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

// Expenses don't store how they were split, so an equal split is recognised by
// its shares being exactly what an equal split would produce.
export function isEqualSplit(
  expense: Pick<ExpenseDoc, "amountCents" | "participantShares">,
): boolean {
  const equalShares = calculateEqualShares(
    expense.amountCents,
    Object.keys(expense.participantShares),
  );
  return Object.entries(expense.participantShares).every(
    ([email, share]) => equalShares[email] === share,
  );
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

function resolveExpenseFields(
  group: GroupDoc,
  input: ExpenseCreateInput,
  defaultPayerEmail: string,
): Pick<ExpenseDoc, "description" | "amountCents" | "paidByEmail" | "participantShares"> {
  const paidByEmail = normalizeEmail(input.paidByEmail ?? defaultPayerEmail);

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

  return {
    description: input.description,
    amountCents: input.amountCents,
    paidByEmail,
    participantShares,
  };
}

export async function addExpense(
  db: Db,
  group: GroupDoc,
  input: ExpenseCreateInput,
  createdByEmail: string,
): Promise<ExpenseDoc> {
  assertMember(group, createdByEmail);

  const expense: ExpenseDoc = {
    _id: new ObjectId(),
    groupId: group._id,
    ...resolveExpenseFields(group, input, createdByEmail),
    createdByEmail,
    createdAt: new Date(),
  };

  await expenses(db).insertOne(expense);
  return expense;
}

// shortcut: last save wins if two people edit the same expense at once, add a
// version check if that starts to happen.
export async function updateExpense(
  db: Db,
  group: GroupDoc,
  expenseId: string,
  input: ExpenseCreateInput,
): Promise<ExpenseDoc> {
  const [existing] = await findGroupExpenses(db, group, [expenseId]);
  const updated = await expenses(db).findOneAndUpdate(
    { _id: existing._id, groupId: group._id },
    { $set: resolveExpenseFields(group, input, existing.paidByEmail) },
    { returnDocument: "after" },
  );
  if (!updated) {
    throw new ExpenseNotFoundError();
  }
  return updated;
}

async function findGroupExpenses(
  db: Db,
  group: GroupDoc,
  expenseIds: string[],
): Promise<ExpenseDoc[]> {
  const ids = [...new Set(expenseIds)];
  if (!ids.every((id) => ObjectId.isValid(id))) {
    throw new ExpenseNotFoundError();
  }
  const found = await expenses(db)
    .find({ _id: { $in: ids.map((id) => new ObjectId(id)) }, groupId: group._id })
    .toArray();
  if (found.length !== ids.length) {
    throw new ExpenseNotFoundError();
  }
  return found;
}

// Everything is checked before the first write, and the member is added before
// any share, so a failure part-way never leaves a non-member owing money.
// Retrying is safe: expenses that already include the member are skipped.
export async function addMemberToExpenses(
  db: Db,
  group: GroupDoc,
  memberEmail: string,
  expenseIds: string[],
): Promise<GroupDoc> {
  const email = normalizeEmail(memberEmail);
  const toUpdate = (await findGroupExpenses(db, group, expenseIds)).filter(
    (expense) => !Object.hasOwn(expense.participantShares, email),
  );
  for (const expense of toUpdate) {
    if (!isEqualSplit(expense)) throw new CustomSplitError(expense.description);
  }

  const updatedGroup = await addMemberByEmail(db, group._id, email);

  for (const { _id, amountCents, participantShares, description } of toUpdate) {
    const participantEmails = [...Object.keys(participantShares), email];
    // Matching on what we read stops a simultaneous edit from being paired
    // with shares calculated for the old amount.
    const result = await expenses(db).updateOne(
      { _id, amountCents, participantShares },
      { $set: { participantShares: calculateEqualShares(amountCents, participantEmails) } },
    );
    if (result.matchedCount === 0) throw new ExpenseConflictError(description);
  }

  return updatedGroup;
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
