import { Fragment, createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BillInput } from "./BillInput";
import { ServiceChargeInput } from "./ServiceChargeInput";

function renderServiceCharge(serviceCharge: string): string {
  return renderToStaticMarkup(createElement(ServiceChargeInput, { serviceCharge, onChange: () => {} }));
}

describe("ServiceChargeInput", () => {
  it('A "Service charge %" input (0-25, default 0) below the bill', () => {
    const markup = renderServiceCharge("0");

    expect(markup).toContain('<label for="service-charge">Service charge %</label>');
    expect(markup).toContain('id="service-charge"');
    expect(markup).toContain('inputMode="decimal"');
    expect(markup).toContain('value="0"');
    expect(markup).toContain('placeholder="0"');

    // The field sits directly after the bill input in the card.
    const card = renderToStaticMarkup(
      createElement(
        Fragment,
        null,
        createElement(BillInput, { bill: "", onChange: () => {} }),
        createElement(ServiceChargeInput, { serviceCharge: "0", onChange: () => {} }),
      ),
    );
    const billIndex = card.indexOf('id="bill"');
    const serviceChargeIndex = card.indexOf('id="service-charge"');
    expect(billIndex).toBeGreaterThanOrEqual(0);
    expect(serviceChargeIndex).toBeGreaterThan(billIndex);
  });
});
