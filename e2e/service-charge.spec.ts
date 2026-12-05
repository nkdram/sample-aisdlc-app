import { expect, test } from "@playwright/test";

// SAMPLE-AISDLC-APP-13: a service charge % input (0-25, default 0) below the bill,
// its own result row, and totals/per-person that include it.

test('A "Service charge %" input (0-25, default 0) below the bill', async ({ page }) => {
  await page.goto("/");

  const input = page.getByLabel("Service charge %");
  await expect(input).toHaveValue("0");

  // It sits directly after the Bill field.
  const billIndex = await page.locator("label").evaluateAll((nodes) =>
    nodes.findIndex((node) => node.textContent === "Bill")
  );
  const serviceIndex = await page.locator("label").evaluateAll((nodes) =>
    nodes.findIndex((node) => node.textContent === "Service charge %")
  );
  expect(serviceIndex).toBe(billIndex + 1);
});

test("The service charge is shown as its own row in the result", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Bill").fill("100");
  await page.getByLabel("Service charge %").fill("10");

  await expect(page.getByTestId("service-charge")).toHaveText("$10.00");
  const labels = page.locator("dl.result dt");
  await expect(labels).toHaveText(["Tip", "Service charge", "Total", "Per person", "Tip per person"]);
});

test("Totals and per-person amounts update with the service charge", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Bill").fill("100");
  await page.getByLabel("People").fill("4");

  await expect(page.getByTestId("total")).toHaveText("$115.00");
  await expect(page.getByTestId("per-person")).toHaveText("$28.75");

  await page.getByLabel("Service charge %").fill("10");
  await expect(page.getByTestId("total")).toHaveText("$125.00");
  await expect(page.getByTestId("per-person")).toHaveText("$31.25");
});

test("rejects a service charge above 25", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Bill").fill("100");
  await page.getByLabel("Service charge %").fill("26");

  await expect(page.getByRole("alert")).toHaveText("Service charge must be between 0 and 25%");
});
