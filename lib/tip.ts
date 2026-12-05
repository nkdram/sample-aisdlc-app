/** What one person pays when a bill and its tip are split evenly. Pure: no rounding surprises in the UI. */
export interface TipInput {
  /** Bill before tip, in the currency's main unit (e.g. 42.5). */
  readonly bill: number;
  /** Tip as a percentage of the bill (e.g. 15). */
  readonly tipPercent: number;
  /** How many people share the bill; at least 1. */
  readonly people: number;
  /** Service charge as a percentage of the bill (0-25); defaults to 0 so existing callers keep working. */
  readonly serviceChargePercent?: number;
}

export interface TipResult {
  readonly tip: number;
  /** The service charge alone, rounded to cents. */
  readonly serviceCharge: number;
  readonly total: number;
  readonly perPerson: number;
  /** The tip alone, split evenly and rounded to cents. */
  readonly tipPerPerson: number;
  /** The service charge alone, split evenly and rounded to cents. */
  readonly serviceChargePerPerson: number;
}

export class TipInputError extends Error {}

/** Largest bill the splitter accepts, in the currency's main unit. */
export const MAX_BILL = 1_000_000;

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

export function splitBill({ bill, tipPercent, people, serviceChargePercent = 0 }: TipInput): TipResult {
  if (!Number.isFinite(bill) || bill < 0) throw new TipInputError("Bill must be zero or more");
  if (bill > MAX_BILL) throw new TipInputError("Bill is too large (max 1,000,000)");
  if (!hasAtMostTwoDecimals(bill)) throw new TipInputError("Use at most 2 decimals");
  if (!Number.isFinite(tipPercent) || tipPercent < 0 || tipPercent > 100) throw new TipInputError("Tip must be between 0 and 100%");
  if (!Number.isFinite(serviceChargePercent) || serviceChargePercent < 0 || serviceChargePercent > 25) {
    throw new TipInputError("Service charge must be between 0 and 25%");
  }
  if (!Number.isInteger(people) || people < 1) throw new TipInputError("At least one person must pay");
  // The tip is calculated on the bill before the service charge (decided for this ticket:
  // bill 100, service 10%, tip 15% -> tip 15, service 10, total 125).
  const tip = roundCents((bill * tipPercent) / 100);
  const serviceCharge = roundCents((bill * serviceChargePercent) / 100);
  const total = roundCents(bill + serviceCharge + tip);
  return {
    tip,
    serviceCharge,
    total,
    perPerson: roundCents(total / people),
    tipPerPerson: roundCents(tip / people),
    serviceChargePerPerson: roundCents(serviceCharge / people),
  };
}

/** Formats a bill/tip/per-person summary for sharing. */
export function summaryText(
  result: TipResult,
  input: TipInput,
  format: (n: number) => string
): string {
  const service = (input.serviceChargePercent ?? 0) > 0
    ? ` + service ${format(result.serviceCharge)} (${input.serviceChargePercent}%)`
    : "";
  return `Bill ${format(input.bill)}${service} + tip ${format(result.tip)} (${input.tipPercent}%) = ${format(result.total)}. Each of ${input.people} pays ${format(result.perPerson)}.`;
}

/** Tip presets shown as buttons. */
export const TIP_PRESETS = [10, 15, 20] as const;
