import { getBaseUrl } from "@repo/config/base-url";
import { contentPath } from "@repo/config/routes";
import { filesHref } from "@repo/config/url";
import { locales } from "@repo/internationalization/locales";
import { expect, test, vi } from "vitest";
import { getContentSlug } from "../src/lib/routes";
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

test.each([
  ["ja", "blog", "日本語とC++"],
  ["zh", "projects", "问答&案例#1?"],
  ["en", "legal", "50%/%2B%20"],
] as const)(
  "%s %s pages and social cards decode the slug only once",
  (locale, collection, slug) => {
    const url = `https://example.com${contentPath(locale, collection, slug)}`;
    expect(getContentSlug(new Request(`${url}?q=search`))).toBe(slug);
    expect(getContentSlug(new Request(`${url}/opengraph-image`))).toBe(slug);
  }
);

test("robots excludes private routes and points to the public sitemap", async () => {
  const directives = (await GET().text()).split("\n");
  expect(directives).toContain("Sitemap: https://example.com/sitemap.xml");
  for (const path of ["/api/", "/studio", "/files"]) {
    expect(directives).toContain(`Disallow: ${path}`);
  }
  for (const locale of locales) {
    expect(directives).toContain(`Disallow: ${filesHref(locale)}`);
  }
});

test.each(["", "%", "%C0%AF"])(
  "rejects absent or malformed slug %s",
  (slug) => {
    expect(
      getContentSlug(new Request(`https://example.com/ja/blog/${slug}`))
    ).toBeNull();
  }
);
