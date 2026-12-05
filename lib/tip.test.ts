import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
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

  it("round-trips 10,000 seeded random cent amounts", () => {
    const rng = mulberry32(12345);
    for (let i = 0; i < 10_000; i++) {
      const cents = Math.floor(rng() * 1_000_001);
      const amount = cents / 100;
      expect(roundCents(amount)).toBe(amount);
    }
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
      serviceChargePerPerson: 0,
    });
  });

  it("rounds to cents", () => {
    expect(splitBill({ bill: 10, tipPercent: 10, people: 3 })).toEqual({
      tip: 1,
      serviceCharge: 0,
      total: 11,
      perPerson: 3.67,
      tipPerPerson: 0.33,
      serviceChargePerPerson: 0,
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
      serviceChargePerPerson: 0,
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
      serviceChargePerPerson: 0,
    });
    expect(splitBill({ bill: 1_000_000.0, tipPercent: 15, people: 1 })).toEqual({
      tip: 150_000,
      serviceCharge: 0,
      total: 1_150_000,
      perPerson: 1_150_000,
      tipPerPerson: 150_000,
      serviceChargePerPerson: 0,
    });
  });

  it("accepts two-decimal amounts without float drift", () => {
    expect(splitBill({ bill: 0.1, tipPercent: 10, people: 1 })).toEqual({
      tip: 0.01,
      serviceCharge: 0,
      total: 0.11,
      perPerson: 0.11,
      tipPerPerson: 0.01,
      serviceChargePerPerson: 0,
    });
    expect(splitBill({ bill: 42.5, tipPercent: 15, people: 2 })).toEqual({
      tip: 6.38,
      serviceCharge: 0,
      total: 48.88,
      perPerson: 24.44,
      tipPerPerson: 3.19,
      serviceChargePerPerson: 0,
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
      serviceChargePerPerson: 10,
    });
  });

  it("Totals and per-person amounts include the service charge.", () => {
    const result = splitBill({ bill: 100, tipPercent: 15, people: 4, serviceChargePercent: 10 });
    expect(result.serviceCharge).toBe(10);
    expect(result.total).toBe(125);
    expect(result.perPerson).toBe(31.25);
    expect(result.serviceChargePerPerson).toBe(2.5);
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

  it("Unit: 10.005, 1000000, 1000000.01, 0.1.", () => {
    expect(() => splitBill({ bill: 10.005, tipPercent: 15, people: 1 })).toThrow("Use at most 2 decimals");
    expect(splitBill({ bill: 1_000_000, tipPercent: 15, people: 1 })).toEqual({
      tip: 150_000,
      serviceCharge: 0,
      total: 1_150_000,
      perPerson: 1_150_000,
      tipPerPerson: 150_000,
      serviceChargePerPerson: 0,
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
      serviceChargePerPerson: 0,
    });
  });
});
