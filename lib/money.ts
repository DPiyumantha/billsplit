// Client-safe (no server-only imports): builds cents directly from the
// input's digit strings, with no floating-point arithmetic step, so there's
// no float-precision edge case to worry about. Rejects anything that isn't a
// plain, unambiguous amount (commas, trailing garbage, etc.) instead
// of silently truncating it the way parseFloat does.
export function parseAmountToCents(input: string): number | null {
  const trimmed = input.trim();
  if (trimmed === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [rupees, cents = ""] = trimmed.split(".");
  const totalCents = parseInt(rupees, 10) * 100 + parseInt(cents.padEnd(2, "0"), 10);
  // An absurdly large input (e.g. 20+ digits) can overflow to a non-integer
  // float even though the regex above only matched digits — reject it rather
  // than silently handing the caller a value that violates "money is always
  // an exact integer number of cents."
  return Number.isSafeInteger(totalCents) ? totalCents : null;
}

const lkr = new Intl.NumberFormat("en-US", { style: "currency", currency: "LKR" });

export function formatMoney(amountCents: number): string {
  return lkr.format(amountCents / 100);
}
