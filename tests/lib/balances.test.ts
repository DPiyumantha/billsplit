import { describe, expect, test } from "vitest";
import { calculateNetBalances, simplifyDebts } from "@/lib/balances";
import type { ExpenseRecord, SettlementRecord } from "@/lib/balances";

describe("calculateNetBalances", () => {
  test("credits the payer and debits each participant by their exact share for an uneven split", () => {
    const expenses: ExpenseRecord[] = [
      {
        paidByEmail: "alice@example.com",
        amountCents: 1000,
        participantShares: {
          "alice@example.com": 334,
          "bob@example.com": 333,
          "carol@example.com": 333,
        },
      },
    ];

    const net = calculateNetBalances(expenses, []);

    expect(net["alice@example.com"]).toBe(666);
    expect(net["bob@example.com"]).toBe(-333);
    expect(net["carol@example.com"]).toBe(-333);
  });

  test("a settlement of the exact owed amount zeroes out that pair's net balance", () => {
    const expenses: ExpenseRecord[] = [
      {
        paidByEmail: "alice@example.com",
        amountCents: 1000,
        participantShares: {
          "alice@example.com": 500,
          "bob@example.com": 500,
        },
      },
    ];
    const settlements: SettlementRecord[] = [
      { fromEmail: "bob@example.com", toEmail: "alice@example.com", amountCents: 500 },
    ];

    const net = calculateNetBalances(expenses, settlements);

    expect(net["alice@example.com"]).toBe(0);
    expect(net["bob@example.com"]).toBe(0);
  });

  test("net balances across all emails always sum to 0 for a multi-expense + multi-settlement scenario", () => {
    const expenses: ExpenseRecord[] = [
      {
        paidByEmail: "alice@example.com",
        amountCents: 1000,
        participantShares: {
          "alice@example.com": 334,
          "bob@example.com": 333,
          "carol@example.com": 333,
        },
      },
      {
        paidByEmail: "bob@example.com",
        amountCents: 450,
        participantShares: {
          "bob@example.com": 150,
          "carol@example.com": 150,
          "dave@example.com": 150,
        },
      },
      {
        paidByEmail: "carol@example.com",
        amountCents: 999,
        participantShares: {
          "alice@example.com": 333,
          "carol@example.com": 333,
          "dave@example.com": 333,
        },
      },
    ];
    const settlements: SettlementRecord[] = [
      { fromEmail: "dave@example.com", toEmail: "bob@example.com", amountCents: 200 },
      { fromEmail: "bob@example.com", toEmail: "alice@example.com", amountCents: 100 },
    ];

    const net = calculateNetBalances(expenses, settlements);
    const total = Object.values(net).reduce((sum, value) => sum + value, 0);

    expect(total).toBe(0);
  });
});

describe("simplifyDebts", () => {
  test("produces the minimum number of transactions for a 3-person cycle and only positive amounts", () => {
    // A owes 100, B owes 200, C is owed 300 - not a trivial already-zero cycle,
    // and resolvable in 2 transactions (the minimum: 3 people with nonzero
    // balances always need at least n-1 = 2 transactions).
    const net: Record<string, number> = {
      "a@example.com": -100,
      "b@example.com": -200,
      "c@example.com": 300,
    };

    const transactions = simplifyDebts(net);

    expect(transactions.length).toBe(2);
    for (const transaction of transactions) {
      expect(transaction.amountCents).toBeGreaterThan(0);
    }

    const resultingNet: Record<string, number> = {
      "a@example.com": 0,
      "b@example.com": 0,
      "c@example.com": 0,
    };
    for (const { from, to, amountCents } of transactions) {
      resultingNet[from] -= amountCents;
      resultingNet[to] += amountCents;
    }
    expect(resultingNet["a@example.com"]).toBe(net["a@example.com"]);
    expect(resultingNet["b@example.com"]).toBe(net["b@example.com"]);
    expect(resultingNet["c@example.com"]).toBe(net["c@example.com"]);
  });

  test("emits no transactions when all balances are already zero", () => {
    const net: Record<string, number> = {
      "a@example.com": 0,
      "b@example.com": 0,
    };

    expect(simplifyDebts(net)).toEqual([]);
  });

  test("emits exactly one transaction for a simple two-person debt", () => {
    const net: Record<string, number> = {
      "a@example.com": -500,
      "b@example.com": 500,
    };

    const transactions = simplifyDebts(net);

    expect(transactions).toEqual([{ from: "a@example.com", to: "b@example.com", amountCents: 500 }]);
  });
});
