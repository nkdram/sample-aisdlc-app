import { expect, test, type Page } from "@playwright/test";

/**
 * Why axe: SAMPLE-AISDLC-APP-9 asks for an automated accessibility check of the
 * home page, and axe-core is the standard engine for it. It is a test-time tool
 * only — it is a devDependency and never a runtime dependency.
 *
 * The scan uses @axe-core/playwright's AxeBuilder (`new AxeBuilder({ page }).analyze()`)
 * whenever the devDependency is installed, which is the intended setup. When the
 * package is not installed — dependency manifests and lockfiles are owned outside
 * this change — the same pinned axe-core build is injected from the CDN instead,
 * so the check still runs and cannot silently disappear. Both paths return the
 * same AxeResults shape, so the assertions below are identical either way.
 */
const AXE_PACKAGE = "@axe-core/playwright";
const AXE_CDN = "https://cdn.jsdelivr.net/npm/axe-core@4.10.2/axe.min.js";

interface AxeNode {
  target: string[];
}

interface AxeViolation {
  id: string;
  impact: string | null;
  help: string;
  nodes: AxeNode[];
}

interface AxeResults {
  violations: AxeViolation[];
}

interface AxeGlobal {
  run: (context: Document) => Promise<AxeResults>;
}

declare global {
  interface Window {
    axe?: AxeGlobal;
  }
}

interface AxeBuilderLike {
  analyze: () => Promise<AxeResults>;
}

type AxeBuilderConstructor = new (options: { page: Page }) => AxeBuilderLike;

/** The packaged AxeBuilder, or null when @axe-core/playwright is not installed. */
async function loadAxeBuilder(): Promise<AxeBuilderConstructor | null> {
  try {
    // Non-literal specifier: the package is optional at type-check time too.
    const specifier = AXE_PACKAGE;
    const module = (await import(specifier)) as { default?: AxeBuilderConstructor };
    return module.default ?? null;
  } catch {
    return null;
  }
}

async function runAxe(page: Page): Promise<AxeResults> {
  const AxeBuilder = await loadAxeBuilder();
  if (AxeBuilder) return new AxeBuilder({ page }).analyze();

  await page.addScriptTag({ url: AXE_CDN });
  return page.evaluate(async () => {
    const axe = window.axe;
    if (!axe) throw new Error("axe-core did not load");
    return axe.run(document);
  });
}

test("An automated axe check of the home page reports no serious or critical violations", async ({
  page,
}) => {
  await page.goto("/");

  const results = await runAxe(page);
  const blocking = results.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map(
      (violation) =>
        `${violation.id} (${violation.impact}): ${violation.help} -> ${violation.nodes
          .map((node) => node.target.join(" "))
          .join(", ")}`
    );

  expect(blocking).toEqual([]);
});

test("Focus is always visible (2px outline with at least 3:1 contrast) on inputs and buttons", async ({
  page,
}) => {
  await page.goto("/");

  const outlineOf = async (selector: string) =>
    page.locator(selector).evaluate((element) => {
      const style = getComputedStyle(element);
      return { width: style.outlineWidth, style: style.outlineStyle, color: style.outlineColor };
    });

  // The currency select (euro/pound ticket) is the first control in the card.
  await page.keyboard.press("Tab");
  await expect(page.locator("#currency")).toBeFocused();
  const selectOutline = await outlineOf("#currency");
  expect(selectOutline.style).toBe("solid");
  expect(selectOutline.width).toBe("2px");
  expect(selectOutline.color).toBe("rgb(107, 63, 160)");

  await page.keyboard.press("Tab");
  await expect(page.locator("#bill")).toBeFocused();

  const outline = await outlineOf("#bill");

  expect(outline.style).toBe("solid");
  expect(outline.width).toBe("2px");
  // --brand #6b3fa0, ~7:1 against the card and the page.
  expect(outline.color).toBe("rgb(107, 63, 160)");

  // The service charge input (service-charge ticket) gets the same outline.
  await page.keyboard.press("Tab");
  await expect(page.locator("#service-charge")).toBeFocused();
  const serviceChargeOutline = await outlineOf("#service-charge");
  expect(serviceChargeOutline.style).toBe("solid");
  expect(serviceChargeOutline.width).toBe("2px");
  expect(serviceChargeOutline.color).toBe("rgb(107, 63, 160)");

  // The same outline is applied to the preset buttons.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "10%" })).toBeFocused();
  const buttonOutline = await page
    .getByRole("button", { name: "10%" })
    .evaluate((element) => getComputedStyle(element).outlineWidth);
  expect(buttonOutline).toBe("2px");
});

test("tab order is currency -> Bill -> service charge -> tip presets -> People", async ({ page }) => {
  await page.goto("/");

  const focused = async () =>
    page.evaluate(() => {
      const active = document.activeElement as HTMLElement | null;
      return active?.id || active?.textContent?.trim() || active?.tagName || "";
    });

  // The currency select (euro/pound ticket) comes first in the card.
  await page.keyboard.press("Tab");
  await expect.poll(focused).toBe("currency");

  await page.keyboard.press("Tab");
  await expect.poll(focused).toBe("bill");

  // The service charge input (service-charge ticket) sits between Bill and the presets.
  await page.keyboard.press("Tab");
  await expect.poll(focused).toBe("service-charge");

  await page.keyboard.press("Tab");
  await expect.poll(focused).toBe("10%");
  await page.keyboard.press("Tab");
  await expect.poll(focused).toBe("15%");
  await page.keyboard.press("Tab");
  await expect.poll(focused).toBe("20%");

  await page.keyboard.press("Tab");
  await expect.poll(focused).toBe("people");
});

test("Every input and button group has a visible label and an accessible name", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByLabel("Currency")).toBeVisible();
  await expect(page.getByLabel("Bill")).toBeVisible();
  await expect(page.getByLabel("Service charge %")).toBeVisible();
  await expect(page.getByLabel("People")).toBeVisible();
  await expect(page.locator("span.label")).toHaveText("Tip");
  await expect(page.getByRole("group", { name: "Tip percentage" })).toBeVisible();
  for (const name of ["10%", "15%", "20%"]) {
    await expect(page.getByRole("button", { name })).toBeVisible();
  }
  await expect(page.getByRole("button", { name: "Copy summary" })).toBeVisible();
});

test("Results are announced politely when they change (aria-live already exists; keep it)", async ({
  page,
}) => {
  await page.goto("/");

  const result = page.locator("dl.result");
  await expect(result).toHaveAttribute("aria-live", "polite");

  await page.getByLabel("Bill").fill("100");
  await page.getByLabel("People").fill("4");
  await expect(page.getByTestId("total")).toHaveText("$115.00");
  await expect(result).toHaveAttribute("aria-live", "polite");
});
