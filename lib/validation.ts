import { z } from "zod";

export const groupCreateSchema = z.object({
  name: z.string().min(1).max(100),
});

export const memberAddSchema = z.object({
  email: z.email(),
  // Existing equal-split expenses the new member should share.
  expenseIds: z.array(z.string()).default([]),
});

export const expenseCreateSchema = z
  .object({
    description: z.string().min(1).max(200),
    amountCents: z.int().positive(),
    paidByEmail: z.email().optional(),
    splitType: z.enum(["equal", "custom"]),
    participantEmails: z.array(z.email()).min(1),
    customShares: z.record(z.email(), z.int().nonnegative()).optional(),
  })
  .refine(
    (expense) =>
      expense.splitType !== "custom" ||
      (expense.customShares !== undefined &&
        Object.values(expense.customShares).reduce((sum, share) => sum + share, 0) ===
          expense.amountCents),
    {
      message: "customShares must sum to amountCents for a custom split",
      path: ["customShares"],
    },
  );

export const settlementCreateSchema = z.object({
  fromEmail: z.string(),
  toEmail: z.string(),
  amountCents: z.int().positive(),
});
