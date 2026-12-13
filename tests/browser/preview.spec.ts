import { expect, test } from "@playwright/test";
import { draftTitle, enterPreview } from "../fixtures/preview.mjs";
import { openContentPage } from "./content-page";

const STEGA_CHARACTERS = /[\u200b-\u200f\ufeff]/;

test("draft sessions render independently of the published cache", async ({
  page,
  baseURL,
}) => {
  await openContentPage(page, "/en/projects");
  await expect(
    page.getByRole("link", { name: "Disable Draft Mode" })
  ).toBeHidden();

  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).not.toHaveText(draftTitle);
  await enterPreview(page, baseURL);
  const response = await page.reload();
  expect(response?.status()).toBe(200);
  expect(response?.headers()["cache-control"]).toContain("no-store");
  expect(response?.headers()["x-robots-tag"]).toContain("noindex");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Disable Draft Mode" })
  ).toBeVisible();
  expect(await page.title()).not.toMatch(STEGA_CHARACTERS);

  if (!process.env.SANITY_API_READ_TOKEN) {
    await expect(heading).toHaveText(draftTitle);
    expect(await page.title()).not.toContain(draftTitle);
  }
  const article = page.locator('main a[href^="/en/projects/"]').first();
  await expect(page.locator('main [data-slot="skeleton"]')).toHaveCount(0);
  if (await article.count()) {
    await article.click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.title()).not.toMatch(STEGA_CHARACTERS);
  }

  await page.getByRole("link", { name: "Disable Draft Mode" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/en");
  await page.goto("/en/projects");
  await expect(heading).not.toHaveText(draftTitle);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Disable Draft Mode" })
  ).toBeHidden();
  expect(await page.title()).not.toMatch(STEGA_CHARACTERS);
});
