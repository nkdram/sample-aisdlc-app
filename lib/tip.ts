/** What one person pays when a bill and its tip are split evenly. Pure: no rounding surprises in the UI. */
export interface TipInput {
  /** Bill before tip, in the currency's main unit (e.g. 42.5). */
  readonly bill: number;
  /** Tip as a percentage of the bill (e.g. 15). */
  readonly tipPercent: number;
  /** How many people share the bill; at least 1. */
  readonly people: number;
}

export interface TipResult {
  readonly tip: number;
  readonly total: number;
  readonly perPerson: number;
  /** The tip alone, split evenly and rounded to cents. */
  readonly tipPerPerson: number;
}

export class TipInputError extends Error {}

/** Largest bill the splitter accepts, in the currency's main unit. */
export const MAX_BILL = 1_000_000;

/** Most people the splitter accepts; the stepper buttons clamp to this. */
export const MAX_PEOPLE = 50;

/**
 * Steps the people count by delta, clamped to 1..MAX_PEOPLE.
 * A non-finite current (NaN, Infinity) is treated as 1 so the clamp contract always holds.
 */
export function stepPeople(current: number, delta: number): number {
  const base = Number.isFinite(current) ? current : 1;
  return Math.min(MAX_PEOPLE, Math.max(1, base + delta));
}

/**
 * True when the amount has at most two decimal places.
 * Scales with the same String idiom as roundCents so 0.1 is not rejected by float drift;
 * exponent notation (1e-7) is more precise than cents, so it counts as too many decimals.
 */
function hasAtMostTwoDecimals(value: number): boolean {
  if (String(value).includes("e")) return false;
  return Number.isInteger(Number(`${value}e2`));
}

/**
 * Rounds to cents, half away from zero.
 * Throws TipInputError when the input is not a finite number.
 */
export function roundCents(value: number): number {
  if (!Number.isFinite(value)) {
    throw new TipInputError("Amount must be a finite number");
  }

  if (String(value).includes("e")) {
    const result = Math.abs(value) < 0.005 ? 0 : value;
    return result === 0 ? 0 : result;
  }

  const scaled = Number(`${value}e2`);
  const rounded = Math.round(Math.abs(scaled)) * Math.sign(scaled);
  const result = Number(`${rounded}e-2`);
  return Number.isFinite(result) ? (result === 0 ? 0 : result) : value;
}

export function splitBill({ bill, tipPercent, people }: TipInput): TipResult {
  if (Number.isNaN(bill)) throw new TipInputError("Enter an amount like 42.50");
  if (!Number.isFinite(bill) || bill < 0) throw new TipInputError("Bill must be zero or more");
  if (bill > MAX_BILL) throw new TipInputError("Bill is too large (max 1,000,000)");
  if (!hasAtMostTwoDecimals(bill)) throw new TipInputError("Use at most 2 decimals");
  if (!Number.isFinite(tipPercent) || tipPercent < 0 || tipPercent > 100) throw new TipInputError("Tip must be between 0 and 100%");
  if (!Number.isInteger(people) || people < 1) throw new TipInputError("At least one person must pay");
  const tip = roundCents((bill * tipPercent) / 100);
  const total = roundCents(bill + tip);
  return { tip, total, perPerson: roundCents(total / people), tipPerPerson: roundCents(tip / people) };
}

/** Formats a bill/tip/per-person summary for sharing. */
export function summaryText(
  result: TipResult,
  input: TipInput,
  format: (n: number) => string
): string {
  return `Bill ${format(input.bill)} + tip ${format(result.tip)} (${input.tipPercent}%) = ${format(result.total)}. Each of ${input.people} pays ${format(result.perPerson)}.`;
}

/** Tip presets shown as buttons. */
export const TIP_PRESETS = [10, 15, 20] as const;
