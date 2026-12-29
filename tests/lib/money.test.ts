import { expect, test } from "vitest";
import { formatDollars, parseDollarsToCents } from "@/lib/money";

test("parses a plain dollar amount into exact integer cents", () => {
  expect(parseDollarsToCents("12.50")).toBe(1250);
  expect(parseDollarsToCents("1.29")).toBe(129);
  expect(parseDollarsToCents("5")).toBe(500);
  expect(parseDollarsToCents("0.01")).toBe(1);
});

test("trims surrounding whitespace", () => {
  expect(parseDollarsToCents("  12.5\n")).toBe(1250);
});

test("rejects anything that isn't a plain unambiguous dollar amount", () => {
  expect(parseDollarsToCents("")).toBeNull();
  expect(parseDollarsToCents("   ")).toBeNull();
  expect(parseDollarsToCents("1e5")).toBeNull();
  expect(parseDollarsToCents("-5")).toBeNull();
  expect(parseDollarsToCents("+5")).toBeNull();
  expect(parseDollarsToCents("1.2.3")).toBeNull();
  expect(parseDollarsToCents(".5")).toBeNull();
  expect(parseDollarsToCents("5.")).toBeNull();
  expect(parseDollarsToCents("1 000")).toBeNull();
  expect(parseDollarsToCents("1.005")).toBeNull();
  expect(parseDollarsToCents("1,234.56")).toBeNull();
  expect(parseDollarsToCents("12abc")).toBeNull();
  expect(parseDollarsToCents("0x10")).toBeNull();
  expect(parseDollarsToCents("٥")).toBeNull(); // non-ASCII (Arabic-Indic) digit
});

test("rejects an amount large enough to overflow safe-integer precision", () => {
  expect(parseDollarsToCents("99999999999999999999")).toBeNull();
});

test("formats cents as dollars with two decimals and thousands separators", () => {
  expect(formatDollars(5)).toBe("$0.05");
  expect(formatDollars(1234)).toBe("$12.34");
  expect(formatDollars(123456789)).toBe("$1,234,567.89");
});
