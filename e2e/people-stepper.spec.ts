import { expect, test } from "@playwright/test";

test("E2E: click + three times from 1 -> 4 and the per-person amount updates.", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Bill").fill("100");
  await page.getByRole("button", { name: "More people" }).click();
  await page.getByRole("button", { name: "More people" }).click();
  await page.getByRole("button", { name: "More people" }).click();
  await expect(page.getByLabel("People")).toHaveValue("4");
  await expect(page.getByTestId("per-person")).toHaveText("$28.75");
});

test("E2E: - is disabled at 1 and + is disabled at 50.", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Fewer people" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "More people" })).toBeEnabled();

  await page.getByLabel("People").fill("50");
  await expect(page.getByRole("button", { name: "More people" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Fewer people" })).toBeEnabled();
});

test("E2E: typing in the input still works; the buttons step from the typed value.", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("People").fill("7");
  await expect(page.getByLabel("People")).toHaveValue("7");

  await page.getByRole("button", { name: "More people" }).click();
  await expect(page.getByLabel("People")).toHaveValue("8");

  await page.getByRole("button", { name: "Fewer people" }).click();
  await expect(page.getByLabel("People")).toHaveValue("7");
});

test("E2E: stepping from a non-numeric typed value falls back to 1, never NaN.", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("People").fill("abc");

  await page.getByRole("button", { name: "More people" }).click();
  await expect(page.getByLabel("People")).toHaveValue("2");

  await page.getByRole("button", { name: "Fewer people" }).click();
  await expect(page.getByLabel("People")).toHaveValue("1");
});
