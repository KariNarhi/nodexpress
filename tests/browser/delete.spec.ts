/** @file The delete confirmation dialog, including failures. */
import type { Page } from "@playwright/test";
import { addArticle, expect, openArticle, register, test } from "./fixtures.ts";

/** Title of the article created for the current test. */
let title: string;

/** The open confirmation dialog. */
const dialog = (page: Page) => page.getByRole("dialog");
/** Clicks the article's Delete button. */
const openDialog = (page: Page) =>
  page.getByRole("button", { name: "Delete" }).click();
/** Clicks Delete inside the dialog. */
const confirm = (page: Page) =>
  dialog(page).getByRole("button", { name: "Delete" }).click();

// Every test starts on the page of a fresh article of its own
test.beforeEach(async ({ page }) => {
  await register(page);
  title = await addArticle(page);
  await openArticle(page, title);
});

// The same test for both ways of closing
for (const [way, close] of [
  [
    "Cancel",
    (page: Page) => page.getByRole("button", { name: "Cancel" }).click(),
  ],
  ["Escape", (page: Page) => page.keyboard.press("Escape")],
] as const) {
  test(`${way} closes the dialog and deletes nothing`, async ({ page }) => {
    await openDialog(page);
    await expect(dialog(page)).toContainText(`Delete "${title}"?`);
    await close(page);
    await expect(dialog(page)).toBeHidden();
    await page.reload();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  });
}

test("confirming deletes the article", async ({ page }) => {
  await openDialog(page);
  await confirm(page);
  await expect(page).toHaveURL("/");
  await expect(page.getByText("Article deleted")).toBeVisible();
  await expect(page.getByRole("link", { name: title })).toHaveCount(0);
});

test("shows the status when the server refuses", async ({ page, errors }) => {
  // Log out in a second tab, so the first one's CSRF token becomes invalid
  const other = await page.context().newPage();
  await other.goto("/");
  await other.getByRole("button", { name: "Logout" }).click();
  await expect(other.getByText("You are logged out")).toBeVisible();

  await openDialog(page);
  await confirm(page);
  await expect(dialog(page)).toContainText(
    "Could not delete the article (403)"
  );
  await expect(
    dialog(page).getByRole("button", { name: "Delete" })
  ).toBeEnabled();
  expect(errors.join()).toContain("Delete failed");
  errors.length = 0;
});

test("shows a network error", async ({ page, errors }) => {
  // Make the request fail as if the network were down
  await page.route("**/articles/*", (route) =>
    route.request().method() === "DELETE" ? route.abort() : route.continue()
  );
  await openDialog(page);
  await confirm(page);
  await expect(dialog(page)).toContainText(
    "Could not delete the article (network error)"
  );
  await expect(
    dialog(page).getByRole("button", { name: "Delete" })
  ).toBeEnabled();
  expect(errors.length).toBeGreaterThan(0);
  errors.length = 0;
});
