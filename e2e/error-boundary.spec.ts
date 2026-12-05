import { expect, test } from "@playwright/test";

test("shows the error boundary and reports the error when ?crash=1", async ({ page }) => {
  const reported = page.waitForRequest((request) => request.url().includes("/api/errors"));
  await page.route("**/api/errors", async (route) => {
    await route.fulfill({ status: 204, body: "" });
  });

  await page.goto("/?crash=1");

  await expect(page.getByRole("alert")).toContainText("Something went wrong");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  const request = await reported;
  expect(request.method()).toBe("POST");
  const body = request.postDataJSON() as Record<string, unknown>;
  expect(body.message).toBe("Test crash");
  expect(typeof body.stack).toBe("string");
  expect(typeof body.url).toBe("string");
  expect(body.version).toBeTruthy();
  expect(body.source).toBe("error-boundary");
  expect(Object.keys(body).sort()).toEqual([
    "digest",
    "message",
    "source",
    "stack",
    "url",
    "version",
  ]);
});

test("Try again re-renders the normal page", async ({ page }) => {
  await page.route("**/api/errors", async (route) => {
    await route.fulfill({ status: 204, body: "" });
  });

  await page.goto("/?crash=1");
  await expect(page.getByRole("alert")).toContainText("Something went wrong");

  await page.getByRole("button", { name: "Try again" }).click();

  await expect(page.getByRole("heading", { name: "Tip splitter" })).toBeVisible();
  await expect(page.getByLabel("Bill")).toBeVisible();
});
