import { describe, expect, it } from "vitest";
import { useTipCalculation } from "./useTipCalculation";

describe("useTipCalculation with a currency", () => {
  it("The choice changes formatting only, never the calculation", () => {
    const usd = useTipCalculation("100", 15, "4", "USD");
    const eur = useTipCalculation("100", 15, "4", "EUR");
    const gbp = useTipCalculation("100", 15, "4", "GBP");

    // Identical numbers in every currency.
    expect(usd.result).toEqual({
      tip: 15,
      serviceCharge: 0,
      total: 115,
      perPerson: 28.75,
      tipPerPerson: 3.75,
    });
    expect(eur.result).toEqual(usd.result);
    expect(gbp.result).toEqual(usd.result);

    // Only the formatting differs.
    expect(usd.summary).toBe("Bill $100.00 + tip $15.00 (15%) = $115.00. Each of 4 pays $28.75.");
    expect(eur.summary).toBe(
      "Bill 100,00\u00a0€ + tip 15,00\u00a0€ (15%) = 115,00\u00a0€. Each of 4 pays 28,75\u00a0€."
    );
    expect(gbp.summary).toBe("Bill £100.00 + tip £15.00 (15%) = £115.00. Each of 4 pays £28.75.");
  });

  it("The bill input accepts a comma as the decimal separator when EUR is selected", () => {
    const comma = useTipCalculation("42,50", 15, "1", "EUR");
    const dot = useTipCalculation("42.50", 15, "1", "EUR");

    expect(comma.error).toBeNull();
    expect(comma.result).toEqual(dot.result);
    expect(comma.result).toEqual({
      tip: 6.38,
      serviceCharge: 0,
      total: 48.88,
      perPerson: 48.88,
      tipPerPerson: 6.38,
    });
    expect(comma.summary).toBe(dot.summary);
  });

  it("rejects a comma decimal separator outside EUR", () => {
    expect(useTipCalculation("42,50", 15, "1", "USD")).toEqual({
      result: null,
      error: "Enter an amount like 42.50",
      summary: "",
      canCopy: false,
    });
  });

  it("Totals and per-person amounts include the service charge.", () => {
    const calc = useTipCalculation("100", 15, "4", "USD", "10");
    expect(calc.result).toEqual({
      tip: 15,
      serviceCharge: 10,
      total: 125,
      perPerson: 31.25,
      tipPerPerson: 3.75,
    });
    expect(calc.error).toBeNull();
    expect(calc.summary).toBe(
      "Bill $100.00 + service $10.00 (10%) + tip $15.00 (15%) = $125.00. Each of 4 pays $31.25."
    );
  });

  it("rejects a service charge outside 0-25", () => {
    expect(useTipCalculation("100", 15, "1", "USD", "26")).toEqual({
      result: null,
      error: "Service charge must be between 0 and 25%",
      summary: "",
      canCopy: false,
    });
  });

  it("The service charge input accepts a comma as the decimal separator when EUR is selected", () => {
    const comma = useTipCalculation("100", 15, "4", "EUR", "10,5");
    const dot = useTipCalculation("100", 15, "4", "EUR", "10.5");

    expect(comma.error).toBeNull();
    expect(comma.result).toEqual(dot.result);
    expect(comma.result).toEqual({
      tip: 15,
      serviceCharge: 10.5,
      total: 125.5,
      perPerson: 31.38,
      tipPerPerson: 3.75,
    });
    expect(comma.summary).toBe(dot.summary);
  });

  it("rejects a comma decimal service charge outside EUR", () => {
    expect(useTipCalculation("100", 15, "1", "USD", "10,5")).toEqual({
      result: null,
      error: "Service charge must be between 0 and 25%",
      summary: "",
      canCopy: false,
    });
  });

  it("keeps the empty and invalid states unchanged", () => {
    expect(useTipCalculation("", 15, "1", "EUR")).toEqual({
      result: null,
      error: null,
      summary: "",
      canCopy: false,
    });
    expect(useTipCalculation("10", 15, "0", "EUR")).toEqual({
      result: null,
      error: "At least one person must pay",
      summary: "",
      canCopy: false,
    });
  });
});
