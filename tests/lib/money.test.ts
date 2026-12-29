import { expect, test } from "vitest";
import { formatMoney, parseAmountToCents } from "@/lib/money";

test("parses a plain amount into exact integer cents", () => {
  expect(parseAmountToCents("12.50")).toBe(1250);
  expect(parseAmountToCents("1.29")).toBe(129);
  expect(parseAmountToCents("5")).toBe(500);
  expect(parseAmountToCents("0.01")).toBe(1);
});

test("trims surrounding whitespace", () => {
  expect(parseAmountToCents("  12.5\n")).toBe(1250);
});

test("rejects anything that isn't a plain unambiguous amount", () => {
  expect(parseAmountToCents("")).toBeNull();
  expect(parseAmountToCents("   ")).toBeNull();
  expect(parseAmountToCents("1e5")).toBeNull();
  expect(parseAmountToCents("-5")).toBeNull();
  expect(parseAmountToCents("+5")).toBeNull();
  expect(parseAmountToCents("1.2.3")).toBeNull();
  expect(parseAmountToCents(".5")).toBeNull();
  expect(parseAmountToCents("5.")).toBeNull();
  expect(parseAmountToCents("1 000")).toBeNull();
  expect(parseAmountToCents("1.005")).toBeNull();
  expect(parseAmountToCents("1,234.56")).toBeNull();
  expect(parseAmountToCents("12abc")).toBeNull();
  expect(parseAmountToCents("0x10")).toBeNull();
  expect(parseAmountToCents("٥")).toBeNull(); // non-ASCII (Arabic-Indic) digit
});

test("rejects an amount large enough to overflow safe-integer precision", () => {
  expect(parseAmountToCents("99999999999999999999")).toBeNull();
});

test("formats cents as LKR with two decimals and thousands separators", () => {
  expect(formatMoney(5)).toBe("LKR\u00a00.05");
  expect(formatMoney(1234)).toBe("LKR\u00a012.34");
  expect(formatMoney(123456789)).toBe("LKR\u00a01,234,567.89");
});
