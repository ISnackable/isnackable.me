import { expect, test } from "@playwright/test";
import { enterPreview } from "../fixtures/preview.mjs";

const article = "/en/blog/test-module-fixture";
const edge = "cloudflare-cdn-cache-control";

test("only repeat public page reads and public cards get a shared cache policy", async ({
  request,
}) => {
  const first = await request.get(article);
  expect(first.status()).toBe(200);
  expect(first.headers()[edge]).toBe("no-store");
  expect(first.headers()["set-cookie"]).toContain("locale=en");

  const repeat = await request.get(article);
  expect(repeat.headers()[edge]).toBe(
    "public, max-age=60, stale-while-revalidate=30"
  );
  expect(repeat.headers()["content-security-policy-report-only"]).toContain(
    "https://giscus.app"
  );
  expect(repeat.headers().vary).toContain("Cookie");
  expect(repeat.headers()["cache-tag"].split(",")).toContain("portfolio");

  const card = await request.get(`${article}/opengraph-image`);
  expect(card.headers()[edge]).toContain("max-age=3600");
  expect(card.headers()["cache-tag"].split(",")).toContain("portfolio");
  expect(card.headers().vary).toContain("Cookie");

  const query = await request.get(`${article}?giscus=callback`);
  expect(query.headers()[edge]).toBe("no-store");
  const authenticated = await request.get(article, {
    headers: { Authorization: "Bearer test-only" },
  });
  expect(authenticated.headers()[edge]).toBe("no-store");
  const unrelated = await Promise.all(
    ["locale=en; _ga=example", "locale=en; arbitrary=1"].map((cookie) =>
      request.get(article, { headers: { Cookie: cookie } })
    )
  );
  expect(unrelated.map((item) => item.headers()[edge])).toEqual([
    "no-store",
    "no-store",
  ]);
  const files = await request.get("/en/files");
  expect(files.headers()["content-security-policy"]).toContain(
    "frame-src 'none'"
  );
  expect(
    files.headers()["content-security-policy-report-only"]
  ).toBeUndefined();
  expect(files.headers()[edge]).toBe("no-store");
});

test("preview and invalid cookies cannot populate the public edge cache", async ({
  baseURL,
  page,
}) => {
  await page.request.get(article);
  await enterPreview(page, baseURL);
  const preview = await page.request.get(article);
  expect(
    preview.headers()["content-security-policy-report-only"]
  ).toBeUndefined();
  expect(preview.headers()[edge]).toBe("no-store");
  expect(preview.headers()["cache-control"]).toContain("private");
  await page
    .context()
    .addCookies([{ name: "sanity-preview", value: "invalid", url: baseURL }]);
  const invalid = await page.request.get(article);
  expect(invalid.headers()[edge]).toBe("no-store");
  expect(invalid.headers()["cache-tag"]).toBeUndefined();
});

test("the publish webhook stays disabled without a Worker secret", async ({
  request,
}) => {
  const response = await request.post("/api/sanity/revalidate", {
    data: { _id: "post-1" },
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
