import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PeopleInput } from "./PeopleInput";
import { stepPeople } from "@/lib/tip";

function render(people: string, peopleCount: number): string {
  return renderToStaticMarkup(
    createElement(PeopleInput, { people, onChange: () => {}, onStep: () => {}, peopleCount })
  );
}

describe("PeopleInput stepper", () => {
  it('Buttons "Fewer people" (-) and "More people" (+) on either side of the People input.', () => {
    const markup = render("1", 1);

    const fewer = markup.indexOf('aria-label="Fewer people"');
    const input = markup.indexOf('id="people"');
    const more = markup.indexOf('aria-label="More people"');

    expect(fewer).toBeGreaterThan(-1);
    expect(input).toBeGreaterThan(fewer);
    expect(more).toBeGreaterThan(input);
    expect(markup).toContain(">-</button>");
    expect(markup).toContain(">+</button>");
  });

  it("The count stays between 1 and 50; - is disabled at 1 and + at 50.", () => {
    // The clamp itself is the pure rule in lib/tip.
    expect(stepPeople(1, -1)).toBe(1);
    expect(stepPeople(50, 1)).toBe(50);

    // The buttons disable at the bounds.
    const atMin = render("1", 1);
    expect(atMin).toContain('aria-label="Fewer people" disabled=""');
    expect(atMin).not.toContain('aria-label="More people" disabled');

    const atMax = render("50", 50);
    expect(atMax).toContain('aria-label="More people" disabled=""');
    expect(atMax).not.toContain('aria-label="Fewer people" disabled');
  });

  it("Typing in the input still works; the buttons step from the typed value.", () => {
    // The input stays a controlled text field: the typed string is what renders.
    expect(render("7", 7)).toContain('value="7"');

    // The buttons step from the typed value: PeopleInput forwards the raw delta,
    // and the parent derives the count from the same typed string.
    const peopleInputSource = readFileSync(new URL("./PeopleInput.tsx", import.meta.url), "utf8");
    expect(peopleInputSource).toContain("onChange={(e) => onChange(e.target.value)}");
    expect(peopleInputSource).toContain("onClick={() => onStep(-1)}");
    expect(peopleInputSource).toContain("onClick={() => onStep(1)}");

    const calculatorSource = readFileSync(new URL("../tip-calculator.tsx", import.meta.url), "utf8");
    expect(calculatorSource).toContain("const peopleCount = Number(people)");
    expect(calculatorSource).toContain("stepPeople(peopleCount, delta)");

    // Stepping from a typed value goes through the same pure clamp.
    expect(stepPeople(7, 1)).toBe(8);
    expect(stepPeople(7, -1)).toBe(6);
  });
});
