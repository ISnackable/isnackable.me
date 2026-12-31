import { expect, test } from "@playwright/test";
import { draftTitle, enterPreview } from "../fixtures/preview.mjs";
import { openContentPage } from "./content-page";

const STEGA_CHARACTERS = /[\u200b-\u200f\ufeff]/;
const path = "/en/blog/test-module-fixture";

test("Visual Editing is private, keeps published SEO and exits to the matching public page", async ({
  page,
}) => {
  await openContentPage(page, path);
  const editor = page.locator(
    'astro-island[component-export="PreviewEditor"]:not([ssr])'
  );
  const exit = page.getByRole("link", { name: "Exit preview" });
  const heading = page.getByRole("heading", { level: 1 });
  await expect(editor).toHaveCount(0);
  await expect(exit).toBeHidden();
  await expect(heading).toHaveText("Module tests");
  const canonical = await page
    .locator('link[rel="canonical"]')
    .getAttribute("href");
  const publishedTitle = await page.title();
  expect(publishedTitle).not.toMatch(STEGA_CHARACTERS);

  const response = await enterPreview(page, path);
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
  expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toBe(
    canonical
  );
  await expect(page.locator("main a").first()).toHaveAttribute(
    "href",
    "/preview/en/blog"
  );
  await expect(page.locator("#portfolio-header a").first()).toHaveAttribute(
    "href",
    "/preview/en"
  );
  await expect(
    page.locator('#portfolio-header a[href="/en/files"]').first()
  ).toBeAttached();
  const published = await page.request.get(path);
  expect(await published.text()).not.toContain(draftTitle);

  const status = await page.evaluate(
    async () =>
      (
        await fetch("/preview/perspective", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ perspective: "published" }),
        })
      ).status
  );
  expect(status).toBe(204);
  await page.reload();
  await expect(editor).toHaveCount(1);
  await expect(heading).toHaveText("Module tests");
  await expect(page).toHaveTitle(publishedTitle);

  await exit.click();
  await expect(page).toHaveURL(path);
  await expect(heading).toHaveText("Module tests");
  await expect(editor).toHaveCount(0);
  await expect(exit).toBeHidden();
  await expect(page).toHaveTitle(publishedTitle);
  const expired = await page.request.get(`/preview${path}`, {
    maxRedirects: 0,
  });
  expect(expired.status()).toBe(307);
  expect(expired.headers().location).toBe(path);
  expect(expired.headers()["cache-control"]).toBe("private, no-store");
});

test("preview links and locale switching stay private without changing the reader preference", async ({
  page,
}) => {
  await enterPreview(page, path);
  await page.locator('main a[href="/preview/en/blog"]').click();
  await expect(page).toHaveURL("/preview/en/blog");
  await expect(
    page.locator('a[data-astro-prefetch]:not([data-astro-prefetch="false"])')
  ).toHaveCount(0);
  await expect(page.locator("search form")).toHaveAttribute(
    "action",
    "/preview/en/blog"
  );
  await page.getByRole("button", { name: "Switch language" }).click();
  await page.getByRole("menuitem", { name: "日本語" }).click();
  await expect(page).toHaveURL("/preview/ja/blog");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  expect(
    (await page.context().cookies()).some((cookie) => cookie.name === "locale")
  ).toBe(false);
});

test("missing drafts have a standalone private 404 and a working preview exit", async ({
  page,
}) => {
  const missing = "/ja/blog/no-such-preview-fixture?from=studio";
  const response = await enterPreview(page, missing);
  expect(response?.status()).toBe(404);
  expect(await response?.headerValue("cache-control")).toBe(
    "private, no-store"
  );
  expect(await response?.headerValue("x-robots-tag")).toContain("noindex");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(page.getByRole("contentinfo")).toHaveCount(0);
  await expect(page.locator("main a")).toHaveAttribute("href", "/preview/ja");
  await page.getByRole("link", { name: "Exit preview" }).click();
  await expect(page).toHaveURL(missing);
  await expect(page.locator("#exit-preview")).toHaveCount(0);
  await expect(page.locator("main a")).toHaveAttribute("href", "/ja");
});

test("untrusted preview requests cannot reach draft readers or external redirects", async ({
  request,
}) => {
  const invalid = await request.get(
    "/preview/enable?sanity-preview-secret=invalid"
  );
  expect(invalid.status()).toBe(401);
  expect(invalid.headers()["cache-control"]).toBe("private, no-store");
  const invalidPaths = [
    "/preview//other.example",
    "/preview/en/files",
    "/preview/en/blog/opengraph-image",
  ];
  const responses = await Promise.all(
    invalidPaths.map((route) => request.get(route, { maxRedirects: 0 }))
  );
  for (const response of responses) {
    expect(response.status()).toBe(404);
    expect(response.headers().location).toBeUndefined();
    expect(response.headers()["cloudflare-cdn-cache-control"]).toBe("no-store");
  }
});
