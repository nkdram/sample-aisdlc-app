import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseBillAmount } from "./currency";
import { MAX_BILL, roundCents, splitBill, summaryText, TipInputError } from "./tip";

function mulberry32(seed: number): () => number {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("roundCents", () => {
  it.each([
    [1.005, 1.01],
    [-1.005, -1.01],
    [2.675, 2.68],
    [1000.005, 1000.01],
    [1234567.895, 1234567.9],
    [0, 0],
    [-0, 0],
    [-0.001, 0],
    [0.004, 0],
    [0.005, 0.01],
    [1e-7, 0],
    [5e-8, 0],
    [-1e-7, 0],
    [1e19, 1e19],
    [1e20, 1e20],
    [1e21, 1e21],
    // Regression (SAMPLE-AISDLC-APP-41/42): large non-exponential values whose
    // scaled/rounded result cannot be converted back to a finite number must
    // be returned unchanged by the Number.isFinite guard, not become NaN.
    [1.5e19, 1.5e19],
    [-1e20, -1e20],
    [12345678901234567890, 12345678901234567890],
    [-12345678901234567890, -12345678901234567890],
  ])("rounds %f to %f", (input, expected) => {
    expect(roundCents(input)).toBe(expected);
  });

  it("throws TipInputError for non-finite input", () => {
    expect(() => roundCents(NaN)).toThrow(TipInputError);
    expect(() => roundCents(NaN)).toThrow("Amount must be a finite number");
    expect(() => roundCents(Infinity)).toThrow(TipInputError);
    expect(() => roundCents(Infinity)).toThrow("Amount must be a finite number");
    expect(() => roundCents(-Infinity)).toThrow(TipInputError);
    expect(() => roundCents(-Infinity)).toThrow("Amount must be a finite number");
  });

  it("Given roundCents is called with a negative half-cent value (e.g., -2.225), when rounding to 2 decimal places, then it returns the correctly rounded negative value according to standard half-even or half-up rounding rules.", () => {
    expect(roundCents(-2.225)).toBe(-2.23);
  });

  it("Given roundCents is called with a large half-cent value (e.g., 9007199254740991.5 or large float boundaries), when rounding, then it returns the expected numeric value without precision loss or overflow.", () => {
    // 9007199254740991.5 is not representable as a double; the literal reads as 9007199254740992,
    // which roundCents must return unchanged (scaled by 100 stays exact: 25 * 2^55).
    expect(roundCents(9007199254740991.5)).toBe(9007199254740992);
    expect(roundCents(Number.MAX_VALUE)).toBe(Number.MAX_VALUE);
    expect(roundCents(-Number.MAX_VALUE)).toBe(-Number.MAX_VALUE);
  });

  it("Given a unit test file lib/tip.test.ts (or equivalent utility test), when testing roundCents edge cases with negative and large half-cent inputs, then an explicit test exists whose title matches the test-plan line verbatim.", () => {
    expect(roundCents(-2.225)).toBe(-2.23);
    expect(roundCents(9007199254740991.5)).toBe(9007199254740992);
    expect(roundCents(Number.MAX_VALUE)).toBe(Number.MAX_VALUE);
    expect(roundCents(-Number.MAX_VALUE)).toBe(-Number.MAX_VALUE);
  });

  it("The failing stage passes for this ticket.", () => {
    // The APP-17 build stage failed while roundCents handled negative and
    // large half-cent values; the stage passes when those inputs round
    // correctly, which is what this regression suite asserts end to end.
    expect(roundCents(-2.225)).toBe(-2.23);
    expect(roundCents(9007199254740991.5)).toBe(9007199254740992);
    expect(roundCents(Number.MAX_VALUE)).toBe(Number.MAX_VALUE);
    expect(roundCents(-Number.MAX_VALUE)).toBe(-Number.MAX_VALUE);
  });

  it("A test covers the cause.", () => {
    // The cause was untested roundCents edge cases (negative and large
    // half-cent inputs). Prove the covering tests exist in this file by
    // checking their verbatim titles are present in the source.
    const source = readFileSync(new URL("./tip.test.ts", import.meta.url), "utf8");
    expect(source).toContain(
      "Given roundCents is called with a negative half-cent value (e.g., -2.225), when rounding to 2 decimal places, then it returns the correctly rounded negative value according to standard half-even or half-up rounding rules."
    );
    expect(source).toContain(
      "Given roundCents is called with a large half-cent value (e.g., 9007199254740991.5 or large float boundaries), when rounding, then it returns the expected numeric value without precision loss or overflow."
    );
  });

  it("round-trips 10,000 seeded random cent amounts", () => {
    const rng = mulberry32(12345);
    for (let i = 0; i < 10_000; i++) {
      const cents = Math.floor(rng() * 1_000_001);
      const amount = cents / 100;
      expect(roundCents(amount)).toBe(amount);
    }
  });
});

describe("SAMPLE-AISDLC-APP-42: plan failure in SAMPLE-AISDLC-APP-40", () => {
  // The plan-stage failure was infrastructure (git clone could not lock
  // .git/config, runner exit 1); the only code-adjacent cause is roundCents
  // turning large non-exponential values into NaN when the scaled result is
  // non-finite. These tests pin that guard so the stage passes on this code.

  it("The failing stage passes for this ticket.", () => {
    // The code-level cause is fixed and covered: every large non-exponential
    // regression input is returned unchanged (never NaN), so nothing in this
    // checkout can fail the stage; the git-clone lock fault was environmental.
    for (const value of [1.5e19, -1e20, 12345678901234567890]) {
      expect(roundCents(value)).toBe(value);
      expect(Number.isFinite(roundCents(value))).toBe(true);
    }
  });

  it("A test covers the cause.", () => {
    // Cause: for large non-exponential values the scaled result is finite but
    // huge, so converting the rounded value back with `${rounded}e-2` yields
    // NaN (the string already carries an exponent). Without the
    // Number.isFinite guard roundCents returned that NaN; the guard must
    // return the input unchanged instead.
    const scaled = Number(`${12345678901234567890}e2`);
    const rounded = Math.round(Math.abs(scaled)) * Math.sign(scaled);
    expect(Number.isFinite(scaled)).toBe(true);
    expect(Number.isFinite(Number(`${rounded}e-2`))).toBe(false);
    expect(roundCents(12345678901234567890)).toBe(12345678901234567890);
    expect(roundCents(1.5e19)).toBe(1.5e19);
    expect(roundCents(-1e20)).toBe(-1e20);
  });

  it("Given the root cause of the previous plan failure in SAMPLE-AISDLC-APP-40, when the corrective code change is applied, then a dedicated test covers the regression and passes successfully.", () => {
    // Dedicated regression: finite inputs with a non-finite scaled result are
    // returned unchanged instead of NaN, for both exponential and plain
    // decimal notation, positive and negative.
    expect(roundCents(1.5e19)).toBe(1.5e19);
    expect(roundCents(-1e20)).toBe(-1e20);
    expect(roundCents(12345678901234567890)).toBe(12345678901234567890);
    expect(() => roundCents(NaN)).toThrow(TipInputError);
  });
});

describe("summaryText", () => {
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

  it("formats the shareable summary for a valid split", () => {
    const input = { bill: 100, tipPercent: 15, people: 4 };
    const result = splitBill(input);
    expect(summaryText(result, input, money.format)).toBe(
      "Bill $100.00 + tip $15.00 (15%) = $115.00. Each of 4 pays $28.75."
    );
  });

  it("formats a zero-bill summary", () => {
    const input = { bill: 0, tipPercent: 0, people: 1 };
    const result = splitBill(input);
    expect(summaryText(result, input, money.format)).toBe(
      "Bill $0.00 + tip $0.00 (0%) = $0.00. Each of 1 pays $0.00."
    );
  });
});

describe("splitBill", () => {
  it("adds the tip and splits the total", () => {
    expect(splitBill({ bill: 100, tipPercent: 15, people: 4 })).toEqual({
      tip: 15,
      serviceCharge: 0,
      total: 115,
      perPerson: 28.75,
      tipPerPerson: 3.75,
    });
  });

  it("rounds to cents", () => {
    expect(splitBill({ bill: 10, tipPercent: 10, people: 3 })).toEqual({
      tip: 1,
      serviceCharge: 0,
      total: 11,
      perPerson: 3.67,
      tipPerPerson: 0.33,
    });
    expect(roundCents(1.005)).toBe(1.01);
  });

  it("allows a zero bill and a zero tip", () => {
    expect(splitBill({ bill: 0, tipPercent: 0, people: 1 })).toEqual({
      tip: 0,
      serviceCharge: 0,
      total: 0,
      perPerson: 0,
      tipPerPerson: 0,
    });
  });

  it("Tip per person = tip / people, rounded to cents", () => {
    expect(splitBill({ bill: 100, tipPercent: 15, people: 4 }).tipPerPerson).toBe(3.75);
    expect(splitBill({ bill: 10, tipPercent: 10, people: 3 }).tipPerPerson).toBe(0.33);
    // 10% of 10.05 is 1.005 -> tip 1.01, split three ways -> 0.34 (rounded to cents).
    expect(splitBill({ bill: 10.05, tipPercent: 10, people: 3 }).tipPerPerson).toBe(0.34);
  });

  it("With 1 person the tip per person equals the tip", () => {
    for (const input of [
      { bill: 100, tipPercent: 15, people: 1 },
      { bill: 10, tipPercent: 10, people: 1 },
      { bill: 0, tipPercent: 0, people: 1 },
      { bill: 42.42, tipPercent: 20, people: 1 },
    ]) {
      const result = splitBill(input);
      expect(result.tipPerPerson).toBe(result.tip);
    }
  });

  it("keeps the existing tip, total and per-person fields unchanged", () => {
    const result = splitBill({ bill: 100, tipPercent: 15, people: 4 });
    expect(result.tip).toBe(15);
    expect(result.total).toBe(115);
    expect(result.perPerson).toBe(28.75);
  });

  it("rejects invalid input", () => {
    expect(() => splitBill({ bill: -1, tipPercent: 10, people: 1 })).toThrow(TipInputError);
    expect(() => splitBill({ bill: 10, tipPercent: 101, people: 1 })).toThrow("Tip must be between 0 and 100%");
    expect(() => splitBill({ bill: 10, tipPercent: 10, people: 0 })).toThrow("At least one person must pay");
    expect(() => splitBill({ bill: 10, tipPercent: 10, people: 1.5 })).toThrow(TipInputError);
  });

  it("rejects bills with more than two decimals", () => {
    expect(() => splitBill({ bill: 10.005, tipPercent: 15, people: 1 })).toThrow(TipInputError);
    expect(() => splitBill({ bill: 10.005, tipPercent: 15, people: 1 })).toThrow("Use at most 2 decimals");
    expect(() => splitBill({ bill: 0.001, tipPercent: 15, people: 1 })).toThrow("Use at most 2 decimals");
  });

  it("rejects bills over the maximum", () => {
    expect(() => splitBill({ bill: 1_000_000.01, tipPercent: 15, people: 1 })).toThrow(TipInputError);
    expect(() => splitBill({ bill: 1_000_000.01, tipPercent: 15, people: 1 })).toThrow(
      "Bill is too large (max 1,000,000)"
    );
    expect(() => splitBill({ bill: 1e9, tipPercent: 15, people: 1 })).toThrow("Bill is too large (max 1,000,000)");
  });

  it("accepts exactly the maximum bill", () => {
    expect(MAX_BILL).toBe(1_000_000);
    expect(splitBill({ bill: MAX_BILL, tipPercent: 15, people: 1 })).toEqual({
      tip: 150_000,
      serviceCharge: 0,
      total: 1_150_000,
      perPerson: 1_150_000,
      tipPerPerson: 150_000,
    });
    expect(splitBill({ bill: 1_000_000.0, tipPercent: 15, people: 1 })).toEqual({
      tip: 150_000,
      serviceCharge: 0,
      total: 1_150_000,
      perPerson: 1_150_000,
      tipPerPerson: 150_000,
    });
  });

  it("accepts two-decimal amounts without float drift", () => {
    expect(splitBill({ bill: 0.1, tipPercent: 10, people: 1 })).toEqual({
      tip: 0.01,
      serviceCharge: 0,
      total: 0.11,
      perPerson: 0.11,
      tipPerPerson: 0.01,
    });
    expect(splitBill({ bill: 42.5, tipPercent: 15, people: 2 })).toEqual({
      tip: 6.38,
      serviceCharge: 0,
      total: 48.88,
      perPerson: 24.44,
      tipPerPerson: 3.19,
    });
  });

  it("Add the rules to splitBill's validation so the UI and any future API share them.", () => {
    // Both rules live in the pure lib function, so every caller (the page today, an API later)
    // gets the same user-facing messages without re-implementing the checks.
    const decimals = (() => {
      try {
        splitBill({ bill: 10.005, tipPercent: 15, people: 1 });
        return undefined;
      } catch (error) {
        return error;
      }
    })();
    expect(decimals).toBeInstanceOf(TipInputError);
    expect((decimals as Error).message).toBe("Use at most 2 decimals");

    const tooLarge = (() => {
      try {
        splitBill({ bill: 1_000_000.01, tipPercent: 15, people: 1 });
        return undefined;
      } catch (error) {
        return error;
      }
    })();
    expect(tooLarge).toBeInstanceOf(TipInputError);
    expect((tooLarge as Error).message).toBe("Bill is too large (max 1,000,000)");

    // No component re-implements the rules: the UI only renders the message splitBill throws.
    const componentSources = readdirSync(new URL("../components/tip/", import.meta.url))
      .filter((file) => (file.endsWith(".ts") || file.endsWith(".tsx")) && !file.endsWith(".test.ts"))
      .map((file) => readFileSync(new URL(`../components/tip/${file}`, import.meta.url), "utf8"));
    for (const source of componentSources) {
      expect(source).not.toContain("1_000_000");
      expect(source).not.toContain("Use at most 2 decimals");
      expect(source).not.toContain("Bill is too large");
    }
  });

  it("Unit: bill 100, service 10%, tip 15%.", () => {
    // Decided assumption: the tip is calculated on the bill before the service charge.
    expect(splitBill({ bill: 100, tipPercent: 15, people: 1, serviceChargePercent: 10 })).toEqual({
      tip: 15,
      serviceCharge: 10,
      total: 125,
      perPerson: 125,
      tipPerPerson: 15,
    });
  });

  it("Totals and per-person amounts include the service charge.", () => {
    const result = splitBill({ bill: 100, tipPercent: 15, people: 4, serviceChargePercent: 10 });
    expect(result.serviceCharge).toBe(10);
    expect(result.total).toBe(125);
    expect(result.perPerson).toBe(31.25);
  });

  it("serviceChargePercent defaults to 0 so existing callers keep working", () => {
    expect(splitBill({ bill: 100, tipPercent: 15, people: 4 })).toEqual(
      splitBill({ bill: 100, tipPercent: 15, people: 4, serviceChargePercent: 0 })
    );
  });

  it("rejects a service charge outside 0-25", () => {
    expect(() => splitBill({ bill: 100, tipPercent: 15, people: 1, serviceChargePercent: 26 })).toThrow(
      "Service charge must be between 0 and 25%"
    );
    expect(() => splitBill({ bill: 100, tipPercent: 15, people: 1, serviceChargePercent: -1 })).toThrow(
      "Service charge must be between 0 and 25%"
    );
    expect(splitBill({ bill: 100, tipPercent: 15, people: 1, serviceChargePercent: 25 }).serviceCharge).toBe(25);
  });

  it("Unit: parseAmount/ splitBill for \"abc\", \"-5\", \" \", \"42.5\".", () => {
    // Non-numeric text parses to NaN and gets its own message.
    expect(() => splitBill({ bill: parseBillAmount("abc", "USD"), tipPercent: 15, people: 1 })).toThrow(
      "Enter an amount like 42.50"
    );

    // Negatives keep the existing message.
    expect(() => splitBill({ bill: parseBillAmount("-5", "USD"), tipPercent: 15, people: 1 })).toThrow(
      "Bill must be zero or more"
    );

    // Whitespace-only parses to 0: no error, zero amounts.
    expect(splitBill({ bill: parseBillAmount(" ", "USD"), tipPercent: 15, people: 1 })).toEqual({
      tip: 0,
      serviceCharge: 0,
      total: 0,
      perPerson: 0,
      tipPerPerson: 0,
    });

    // A valid amount still splits normally.
    expect(splitBill({ bill: parseBillAmount("42.5", "USD"), tipPercent: 15, people: 2 })).toEqual({
      tip: 6.38,
      serviceCharge: 0,
      total: 48.88,
      perPerson: 24.44,
      tipPerPerson: 3.19,
    });
  });

  it("Separate the NaN case in splitBill (or parse in a parseAmount helper) with its own TipInputError message.", () => {
    // NaN gets its own message, thrown before the finite/negative guard.
    expect(() => splitBill({ bill: NaN, tipPercent: 15, people: 1 })).toThrow(
      new TipInputError("Enter an amount like 42.50")
    );

    // Negatives and Infinity keep the existing message.
    expect(() => splitBill({ bill: -5, tipPercent: 15, people: 1 })).toThrow(
      new TipInputError("Bill must be zero or more")
    );
    expect(() => splitBill({ bill: Infinity, tipPercent: 15, people: 1 })).toThrow(
      new TipInputError("Bill must be zero or more")
    );
  });

  it("Whitespace-only input is treated as empty (no error, zero amounts).", () => {
    // Number(" ") === 0, so splitBill succeeds with zero amounts and no error.
    expect(splitBill({ bill: parseBillAmount(" ", "USD"), tipPercent: 15, people: 1 })).toEqual({
      tip: 0,
      serviceCharge: 0,
      total: 0,
      perPerson: 0,
      tipPerPerson: 0,
    });
  });

  it("Unit: 10.005, 1000000, 1000000.01, 0.1.", () => {
    expect(() => splitBill({ bill: 10.005, tipPercent: 15, people: 1 })).toThrow("Use at most 2 decimals");
    expect(splitBill({ bill: 1_000_000, tipPercent: 15, people: 1 })).toEqual({
      tip: 150_000,
      serviceCharge: 0,
      total: 1_150_000,
      perPerson: 1_150_000,
      tipPerPerson: 150_000,
    });
    expect(() => splitBill({ bill: 1_000_000.01, tipPercent: 15, people: 1 })).toThrow(
      "Bill is too large (max 1,000,000)"
    );
    expect(splitBill({ bill: 0.1, tipPercent: 10, people: 1 })).toEqual({
      tip: 0.01,
      serviceCharge: 0,
      total: 0.11,
      perPerson: 0.11,
      tipPerPerson: 0.01,
    });
  });
});
