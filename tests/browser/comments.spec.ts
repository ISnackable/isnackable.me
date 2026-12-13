import { expect, test } from "@playwright/test";
import { getGiscusConfig } from "../../packages/comments/config";
import { enterPreview } from "../fixtures/preview.mjs";
import { openContentPage } from "./content-page";

test("configured comments follow the theme and stay out of draft previews", async ({
  page,
  baseURL,
}) => {
  test.skip(
    !getGiscusConfig({
      GISCUS_REPO: process.env.GISCUS_REPO,
      GISCUS_REPO_ID: process.env.GISCUS_REPO_ID,
      GISCUS_CATEGORY: process.env.GISCUS_CATEGORY,
      GISCUS_CATEGORY_ID: process.env.GISCUS_CATEGORY_ID,
    }),
    "Run with the four GISCUS_* identifiers configured at test time."
  );
  // Exercise the real widget while keeping this regression test off GitHub.
  await page.route("https://giscus.app/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Comments fixture</title>",
    })
  );
  await page.addInitScript(() => {
    if (window === window.top) {
      localStorage.setItem("theme", "light");
    }
  });
  await openContentPage(page, "/en/blog/test-module-fixture");
  const widget = page.locator("giscus-widget");
  await expect(widget).toBeAttached();
  await expect(widget).toHaveAttribute("mapping", "specific");
  await expect(widget).toHaveJSProperty("theme", "light");
  const term = await widget.getAttribute("term");
  expect(term?.startsWith("post:")).toBe(true);
  await page.getByRole("button", { name: "Toggle theme" }).click();
  // Giscus updates the live property and sends iframe messages after mounting;
  // its initial reflected HTML attribute intentionally stays unchanged.
  await expect(widget).toHaveJSProperty("theme", "dark");
  await page.reload();
  await expect(widget).toHaveAttribute("term", term as string);

  await enterPreview(page, baseURL);
  await page.reload();
  await expect(
    page.getByRole("link", { name: "Disable Draft Mode" })
  ).toBeVisible();
  await expect(widget).toHaveCount(0);
});
