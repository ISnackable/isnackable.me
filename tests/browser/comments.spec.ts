import { expect, test } from "@playwright/test";
import { getGiscusConfig } from "../../packages/comments/config";
import { enterPreview } from "../fixtures/preview.mjs";
import { openContentPage } from "./content-page";

const config = getGiscusConfig(process.env);
const article = "/en/blog/test-module-fixture";
const telemetry =
  'meta[name="sentry-dsn"], script[src*="googletagmanager.com"]';

test("comments stay absent without a complete configuration", async ({
  page,
}) => {
  test.skip(Boolean(config), "Giscus is configured for this run.");
  await openContentPage(page, article);
  await expect(page.locator("#comments-heading, giscus-widget")).toHaveCount(0);
});

test("configured comments follow the theme and stay out of draft previews", async ({
  page,
  baseURL,
}) => {
  test.skip(
    !config,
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
  await openContentPage(page, `${article}?giscus=fixture`);
  const widget = page.locator("giscus-widget");
  await expect(widget).toBeAttached();
  await expect(widget).toHaveAttribute("mapping", "specific");
  await expect(widget).toHaveJSProperty("theme", "light");
  await expect(page).toHaveURL(article);
  await expect(page.locator(telemetry)).toHaveCount(0);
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
  await expect(page.locator(telemetry)).toHaveCount(0);
});
