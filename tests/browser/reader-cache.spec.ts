import { expect, test } from "@playwright/test";
import { enterPreview } from "../fixtures/preview.mjs";

const article = "/en/blog/test-module-fixture";
const edge = "cloudflare-cdn-cache-control";

test("anonymous and matching locale reads share the published cache policy", async ({
  request,
}) => {
  const first = await request.get(article);
  expect(first.status()).toBe(200);
  expect(first.headers()[edge]).toBe(
    "public, max-age=60, stale-while-revalidate=30"
  );
  expect(first.headers()["cache-control"]).toBe("no-cache");
  expect(first.headers()["set-cookie"]).toBeUndefined();
  expect(first.headers().vary).toContain("Cookie");

  const repeat = await request.get(article, {
    headers: { Cookie: "locale=en" },
  });
  expect(repeat.headers()[edge]).toBe(
    "public, max-age=60, stale-while-revalidate=30"
  );
  expect(repeat.headers()["content-security-policy-report-only"]).toContain(
    "https://giscus.app"
  );
  expect(repeat.headers().vary).toContain("Cookie");
  const tags = repeat.headers()["cache-tag"].split(",");
  expect(tags).toEqual(
    expect.arrayContaining(["s1:post/+", "s1:author", "s1:translations"])
  );
  expect(new Set(tags)).toEqual(
    new Set(first.headers()["cache-tag"].split(","))
  );
  expect(tags).toHaveLength(new Set(tags).size);

  const card = await request.get(`${article}/opengraph-image`);
  expect(card.headers()[edge]).toBe(
    "public, max-age=3600, stale-while-revalidate=60"
  );
  expect(card.headers()["cache-control"]).toBe("no-cache");
  const cardTags = card.headers()["cache-tag"].split(",");
  expect(cardTags).toContain("s1:post/+");
  expect(cardTags).not.toContain("s1:author");
  expect(cardTags).not.toContain("s1:translations");
  // Both render site settings. HTML also renders the legal navigation.
  expect(
    cardTags.some((tag) => tag !== "s1:post/+" && tags.includes(tag))
  ).toBe(true);
  expect(tags.length).toBeGreaterThan(cardTags.length + 2);
  expect(card.headers().vary).toContain("Cookie");

  const query = await request.get(`${article}?giscus=callback`);
  expect(query.headers()[edge]).toBe("no-store");
  const authenticated = await request.get(article, {
    headers: { Authorization: "Bearer test-only" },
  });
  expect(authenticated.headers()[edge]).toBe("no-store");
  const unrelated = await Promise.all(
    ["locale=en; _ga=example", "locale=en; arbitrary=1", "locale=ja"].map(
      (cookie) => request.get(article, { headers: { Cookie: cookie } })
    )
  );
  expect(unrelated.map((item) => item.headers()[edge])).toEqual([
    "no-store",
    "no-store",
    "no-store",
  ]);
  const files = await request.get("/en/files");
  expect(files.headers()["set-cookie"]).toContain("locale=en");
  expect(files.headers()["content-security-policy"]).toContain(
    "frame-src 'none'"
  );
  expect(
    files.headers()["content-security-policy-report-only"]
  ).toBeUndefined();
  expect(files.headers()[edge]).toBe("no-store");
});

test("a localized visit remembers the language for later server redirects", async ({
  page,
}) => {
  const first = await page.goto("/ja/blog/test-module-fixture");
  expect(first?.headers()["set-cookie"]).toBeUndefined();
  await expect
    .poll(
      async () =>
        (await page.context().cookies()).find(({ name }) => name === "locale")
          ?.value
    )
    .toBe("ja");
  const redirect = await page.request.get("/blog", {
    maxRedirects: 0,
    headers: { "Accept-Language": "en" },
  });
  expect(redirect.status()).toBe(307);
  expect(redirect.headers().location).toBe("/ja/blog");
  expect(redirect.headers()[edge]).toBe("no-store");
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("direct visits respect the URL and leave future redirects to the server", async ({
    page,
  }) => {
    await page.goto("/ja/blog/test-module-fixture");
    await expect(page.locator("html")).toHaveAttribute("lang", "ja");
    const redirect = await page.request.get("/blog", {
      maxRedirects: 0,
      headers: { "Accept-Language": "zh" },
    });
    expect(redirect.headers().location).toBe("/zh/blog");
  });
});

test("missing dependencies keep otherwise usable HTML and cards private", async ({
  request,
}) => {
  const responses = await Promise.all([
    request.get("/en/blog/test-missing-tags"),
    request.get("/en/blog/test-missing-tags/opengraph-image"),
  ]);
  for (const response of responses) {
    expect(response.status()).toBe(200);
    expect(response.headers()[edge]).toBe("no-store");
    expect(response.headers()["cache-control"]).toBe("private, no-store");
    expect(response.headers()["cache-tag"]).toBeUndefined();
  }
});

test("preview and invalid cookies cannot populate the public edge cache", async ({
  page,
}) => {
  await page.request.get(article);
  await enterPreview(page, article);
  const preview = await page.request.get(`/preview${article}`);
  expect(
    preview.headers()["content-security-policy-report-only"]
  ).toBeUndefined();
  expect(preview.headers()[edge]).toBe("no-store");
  expect(preview.headers()["cache-control"]).toContain("private");
  const published = await page.request.get(article);
  expect(published.headers()[edge]).toContain("public");
  const invalid = await page.request.get(article, {
    headers: { Cookie: "sanity-preview-session=invalid" },
  });
  expect(invalid.headers()[edge]).toBe("no-store");
  expect(invalid.headers()["cache-tag"]).toBeUndefined();
});

test("revalidation stays disabled without a Worker secret", async ({
  request,
}) => {
  const response = await request.post("/api/sanity/revalidate", {
    data: { syncTags: ["s1:post/+"] },
  });
  expect(response.status()).toBe(503);
  expect(response.headers()["cache-control"]).toContain("no-store");
});

test("published article resources satisfy the staged reader policy", async ({
  page,
}) => {
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      performance.mark(`csp:${event.effectiveDirective}`);
    });
  });
  const response = await page.goto(article);
  expect(response?.headers()["content-security-policy-report-only"]).toContain(
    "object-src 'none'"
  );
  await expect(page.locator("main h1")).toBeVisible();
  const violations = await page.evaluate(() =>
    performance
      .getEntriesByType("mark")
      .map((mark) => mark.name)
      .filter((name) => name.startsWith("csp:"))
  );
  expect(violations).toEqual([]);
});
