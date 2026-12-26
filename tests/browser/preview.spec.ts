import { expect, test } from "@playwright/test";
import { draftTitle, enterPreview } from "../fixtures/preview.mjs";
import { openContentPage } from "./content-page";

const STEGA_CHARACTERS = /[\u200b-\u200f\ufeff]/;
const path = "/en/blog/test-module-fixture";

test("Visual Editing is private, keeps published SEO and exits to the public site", async ({
  page,
  baseURL,
}) => {
  await openContentPage(page, path);
  const editor = page.locator("sanity-astro-visual-editing");
  const exit = page.getByRole("link", { name: "Disable Draft Mode" });
  const heading = page.getByRole("heading", { level: 1 });
  await expect(editor).toHaveCount(0);
  await expect(exit).toBeHidden();
  await expect(heading).toHaveText("Module tests");
  const publishedTitle = await page.title();
  expect(publishedTitle).not.toMatch(STEGA_CHARACTERS);

  await enterPreview(page, baseURL);
  const response = await page.reload();
  expect(response?.status()).toBe(200);
  expect(response?.headers()["cache-control"]).toBe("private, no-store");
  expect(response?.headers()["x-robots-tag"]).toContain("noindex");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex, nofollow"
  );
  await expect(editor).toHaveCount(1);
  await expect(exit).toBeVisible();
  await expect(heading).toHaveText(
    process.env.SANITY_API_READ_TOKEN ? "Module tests" : draftTitle
  );
  await expect(page).toHaveTitle(publishedTitle);

  await enterPreview(page, baseURL, "published");
  await page.reload();
  await expect(editor).toHaveCount(1);
  await expect(heading).toHaveText("Module tests");
  await expect(page).toHaveTitle(publishedTitle);

  await exit.click();
  await expect(page).toHaveURL((url) => url.pathname === "/en");
  await openContentPage(page, path);
  await expect(heading).toHaveText("Module tests");
  await expect(editor).toHaveCount(0);
  await expect(exit).toBeHidden();
  await expect(page).toHaveTitle(publishedTitle);
});
