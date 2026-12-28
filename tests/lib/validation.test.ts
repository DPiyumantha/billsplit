import { describe, expect, test } from "vitest";
import {
  expenseCreateSchema,
  groupCreateSchema,
  memberAddSchema,
  settlementCreateSchema,
} from "@/lib/validation";

describe("groupCreateSchema", () => {
  test("accepts a valid group name", () => {
    expect(groupCreateSchema.safeParse({ name: "Trip to Goa" }).success).toBe(true);
  });

  test("rejects an empty name", () => {
    expect(groupCreateSchema.safeParse({ name: "" }).success).toBe(false);
  });

  test("rejects a name over 100 characters", () => {
    expect(groupCreateSchema.safeParse({ name: "a".repeat(101) }).success).toBe(false);
  });
});

describe("memberAddSchema", () => {
  test("accepts a valid email", () => {
    expect(memberAddSchema.safeParse({ email: "alice@example.com" }).success).toBe(true);
  });

  test("rejects a malformed email", () => {
    expect(memberAddSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
  });
});

describe("expenseCreateSchema", () => {
  test("accepts a valid equal-split expense without customShares", () => {
    const result = expenseCreateSchema.safeParse({
      description: "Dinner",
      amountCents: 3000,
      splitType: "equal",
      participantEmails: ["alice@example.com", "bob@example.com"],
    });
    expect(result.success).toBe(true);
  });

  test("accepts a custom split whose shares sum to amountCents", () => {
    const result = expenseCreateSchema.safeParse({
      description: "Groceries",
      amountCents: 1000,
      splitType: "custom",
      participantEmails: ["alice@example.com", "bob@example.com"],
      customShares: { "alice@example.com": 600, "bob@example.com": 400 },
    });
    expect(result.success).toBe(true);
  });

  test("rejects a custom split whose shares do not sum to amountCents", () => {
    const result = expenseCreateSchema.safeParse({
      description: "Groceries",
      amountCents: 1000,
      splitType: "custom",
      participantEmails: ["alice@example.com", "bob@example.com"],
      customShares: { "alice@example.com": 600, "bob@example.com": 300 },
    });
    expect(result.success).toBe(false);
  });

  test("rejects a custom split with a negative share even if shares sum to amountCents", () => {
    const result = expenseCreateSchema.safeParse({
      description: "Groceries",
      amountCents: 1000,
      splitType: "custom",
      participantEmails: ["alice@example.com", "bob@example.com"],
      customShares: { "alice@example.com": 1500, "bob@example.com": -500 },
    });
    expect(result.success).toBe(false);
  });

  test("rejects a zero amountCents", () => {
    const result = expenseCreateSchema.safeParse({
      description: "Free lunch",
      amountCents: 0,
      splitType: "equal",
      participantEmails: ["alice@example.com"],
    });
    expect(result.success).toBe(false);
  });

  test("rejects a negative amountCents", () => {
    const result = expenseCreateSchema.safeParse({
      description: "Refund",
      amountCents: -500,
      splitType: "equal",
      participantEmails: ["alice@example.com"],
    });
    expect(result.success).toBe(false);
  });

  test("rejects an invalid email in participantEmails", () => {
    const result = expenseCreateSchema.safeParse({
      description: "Dinner",
      amountCents: 3000,
      splitType: "equal",
      participantEmails: ["alice@example.com", "not-an-email"],
    });
    expect(result.success).toBe(false);
  });
});

describe("settlementCreateSchema", () => {
  test("accepts a valid settlement payload", () => {
    const result = settlementCreateSchema.safeParse({
      fromEmail: "alice@example.com",
      toEmail: "bob@example.com",
      amountCents: 1500,
    });
    expect(result.success).toBe(true);
  });

  test("rejects a non-positive amountCents", () => {
    const result = settlementCreateSchema.safeParse({
      fromEmail: "alice@example.com",
      toEmail: "bob@example.com",
      amountCents: 0,
    });
    expect(result.success).toBe(false);
  });
});
