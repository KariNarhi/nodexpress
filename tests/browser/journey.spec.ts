/** @file A typical visit from registration to logging back in. */
import { addArticle, expect, openArticle, register, test } from "./fixtures.ts";

test("register, write, edit, log out and back in", async ({ page }) => {
  const nav = page.getByRole("navigation");
  /** Checks that the navbar shows the logged in links. */
  const loggedIn = async () => {
    await expect(nav.getByRole("button", { name: "Logout" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Add Article" })).toBeVisible();
  };

  const username = await register(page);
  await loggedIn();

  const title = await addArticle(page);
  await expect(page.getByText("Article added")).toBeVisible();

  await openArticle(page, title);
  await expect(page.getByText(`Written by ${username}`)).toBeVisible();
  await page.getByRole("link", { name: "Edit" }).click();
  await page.locator("[name=title]").fill(`${title} edited`);
  await page.getByRole("button", { name: "Update" }).click();
  await expect(page.getByText("Article updated")).toBeVisible();
  await expect(
    page.getByRole("link", { name: `${title} edited` })
  ).toBeVisible();

  await nav.getByRole("button", { name: "Logout" }).click();
  await expect(page.getByText("You are logged out")).toBeVisible();
  await expect(nav.getByRole("link", { name: "Register" })).toBeVisible();

  await page.locator("[name=username]").fill(username);
  await page.locator("[name=password]").fill("pw");
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByText("Logged in")).toBeVisible();
  await loggedIn();
});
