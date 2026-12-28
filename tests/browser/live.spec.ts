import { expect, test } from "@playwright/test";
import { enterPreview } from "../fixtures/preview.mjs";

const article = "/en/blog/test-module-fixture";
const stream = "**/data/live/events/**";

test("only matching published changes offer a refresh and navigation stays voluntary", async ({
  page,
}) => {
  const changes = ["s1:unrelated", "s1:author", "s1:translations"];
  await page.route(stream, async (route) => {
    const url = new URL(route.request().url());
    expect(url.hostname.endsWith(".api.sanity.io")).toBe(true);
    expect([...url.searchParams]).toEqual([["waitFor", "function"]]);
    expect(route.request().headers().authorization).toBeUndefined();
    const tag = changes.shift();
    await route.fulfill({
      contentType: "text/event-stream",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: `data: invalid\n\ndata: ${JSON.stringify({ tags: [tag] })}\n\nevent: goaway\ndata: {}\n\n`,
    });
  });

  const notice = page.locator("#sanity-live");
  const [, response] = await Promise.all([
    page.waitForResponse(stream),
    page.goto(article),
  ]);
  const tags = (await notice.getAttribute("data-tags"))?.split(",");
  const cacheTags = await response?.headerValue("cache-tag");
  const cached = cacheTags
    ?.split(",")
    .map((tag) => tag.trim())
    .filter((tag) => tag.startsWith("s1:"));
  expect(tags).toEqual(cached);
  expect(changes).toHaveLength(2);
  await expect(notice).toBeHidden();

  await page.reload();
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("This page has been updated.");
  expect(changes).toHaveLength(1);
  await Promise.all([
    page.waitForResponse(stream),
    notice.getByRole("button", { name: "Dismiss" }).click(),
  ]);
  expect(changes).toHaveLength(0);
  await expect(notice).toBeVisible();
  await Promise.all([
    page.waitForEvent("load"),
    notice.getByRole("button", { name: "Refresh" }).click(),
  ]);
  await expect(page).toHaveURL(article);
  await expect(notice).toBeHidden();
});

test("preview and degraded pages never open a published live stream", async ({
  page,
}) => {
  await enterPreview(page, article);
  await expect(page.locator("#sanity-live")).toHaveCount(0);
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(
    0
  );
  await page.goto("/en/blog/test-missing-tags");
  await expect(page.locator("#sanity-live")).toHaveCount(0);
});
