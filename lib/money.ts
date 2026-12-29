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
  const totalCents = parseInt(dollars, 10) * 100 + parseInt(cents.padEnd(2, "0"), 10);
  // An absurdly large input (e.g. 20+ digits) can overflow to a non-integer
  // float even though the regex above only matched digits — reject it rather
  // than silently handing the caller a value that violates "money is always
  // an exact integer number of cents."
  return Number.isSafeInteger(totalCents) ? totalCents : null;
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function formatDollars(amountCents: number): string {
  return usd.format(amountCents / 100);
}
