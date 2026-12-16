import { expect, test } from "@playwright/test";
import { getGiscusConfig } from "../../packages/comments/config";
import { enterPreview } from "../fixtures/preview.mjs";
import { openContentPage } from "./content-page";

const config = getGiscusConfig(process.env);
const article = "/en/blog/test-module-fixture";
const discussions = "Browse discussions on GitHub";
const telemetry =
  'meta[name="sentry-dsn"], script[src*="googletagmanager.com"]';

test("comments stay absent without a complete configuration", async ({
  page,
}) => {
  test.skip(Boolean(config), "Giscus is configured for this run.");
  await openContentPage(page, article);
  await expect(page.locator("#comments-heading, giscus-widget")).toHaveCount(0);
  await expect(page.getByRole("link", { name: discussions })).toHaveCount(0);
});

test.describe("configured comments", () => {
  test.skip(
    !config,
    "Run with the four GISCUS_* identifiers configured at test time."
  );
  test("follow the theme and stay out of draft previews", async ({
    page,
    baseURL,
  }) => {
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
    const link = page.getByRole("link", { name: discussions });
    await expect(link).toHaveAttribute(
      "href",
      `https://github.com/${config?.repo}/discussions`
    );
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
    await expect(link).toHaveCount(0);
    await expect(page.locator(telemetry)).toHaveCount(0);
  });

  test("keep the Discussions link when storage is blocked", async ({
    page,
  }) => {
    // A sandbox without allow-same-origin denies storage. Allow the page's
    // own modules to load from the resulting opaque origin.
    await page.route(article, async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: {
          ...response.headers(),
          "content-security-policy": "sandbox allow-scripts",
        },
      });
    });
    await page.route("**/_astro/*.js", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: { ...response.headers(), "access-control-allow-origin": "*" },
      });
    });
    await openContentPage(page, article);
    await expect(page.getByRole("link", { name: discussions })).toBeVisible();
    await expect(page.locator("giscus-widget")).toHaveCount(0);
  });

  test("keep the Discussions link if the widget module cannot load", async ({
    page,
  }) => {
    await page.route("**/_astro/giscus.*.js", (route) =>
      route.abort("blockedbyclient")
    );
    await openContentPage(page, article);
    await expect(page.getByRole("link", { name: discussions })).toBeVisible();
    await expect(page.locator("giscus-widget")).toHaveCount(0);
  });

  test("keep the Discussions link when a remote iframe is blocked", async ({
    page,
  }) => {
    await page.route("https://giscus.app/**", (route) =>
      route.abort("blockedbyclient")
    );
    const blocked = page.waitForEvent("requestfailed", (request) =>
      request.url().startsWith("https://giscus.app/")
    );
    await openContentPage(page, article);
    await page
      .getByRole("heading", { name: "Comments", exact: true })
      .scrollIntoViewIfNeeded();
    await blocked;
    await expect(page.getByRole("link", { name: discussions })).toBeVisible();
    await expect(page.locator("main h1")).toBeVisible();
  });
});
