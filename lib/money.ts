// Client-safe (no server-only imports): builds cents directly from the
// input's digit strings, with no floating-point arithmetic step, so there's
// no float-precision edge case to worry about. Rejects anything that isn't a
// plain, unambiguous dollar amount (commas, trailing garbage, etc.) instead
// of silently truncating it the way parseFloat does.
export function parseDollarsToCents(input: string): number | null {
  const trimmed = input.trim();
  if (trimmed === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [dollars, cents = ""] = trimmed.split(".");
  return parseInt(dollars, 10) * 100 + parseInt(cents.padEnd(2, "0"), 10);
}
