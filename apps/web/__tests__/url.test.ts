import { filesHref, getBaseUrl } from "@repo/config/url";
import { locales } from "@repo/internationalization/locales";
import { expect, test, vi } from "vitest";
import { GET } from "../src/pages/robots.txt";

vi.mock("@/lib/site-url", () => ({ siteUrl: new URL("https://example.com") }));

test.each([
  ["example.workers.dev", "https://example.workers.dev/"],
  ["https://example.com", "https://example.com/"],
  ["http://localhost:3001", "http://localhost:3001/"],
  [undefined, "http://localhost:3001/"],
])("normalizes the site origin %s", (input, expected) => {
  expect(getBaseUrl(input).href).toBe(expected);
});

test("robots excludes private routes and points to the public sitemap", async () => {
  const directives = (await GET().text()).split("\n");
  expect(directives).toContain("Sitemap: https://example.com/sitemap.xml");
  for (const path of ["/api/", "/studio", "/files", "/resume/pdf"]) {
    expect(directives).toContain(`Disallow: ${path}`);
  }
  for (const locale of locales) {
    expect(directives).toContain(`Disallow: ${filesHref(locale)}`);
    expect(directives).toContain(`Disallow: /${locale}/resume/pdf`);
  }
});
