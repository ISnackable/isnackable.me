// @vitest-environment jsdom

import { pageRoutes } from "@repo/cms/content/pages";
import { RESUME_QUERY } from "@repo/cms/queries/resume";
import { sanityClient } from "@repo/cms/server/client";
import { locales } from "@repo/internationalization/locales";
import { evaluate, parse } from "groq-js";
import { beforeEach, expect, test } from "vitest";
import { GET } from "../src/pages/sitemap.xml";
import { evaluateSanityQuery } from "./fixtures/sanity-query";

const requests: Request[] = [];
let failNext: boolean;
sanityClient.config({
  resolveFetch: () => (input, init) => {
    const request = new Request(input, init);
    requests.push(request);
    if (failNext) {
      failNext = false;
      return Promise.resolve(
        Response.json({ error: "CMS unavailable" }, { status: 400 })
      );
    }
    return evaluateSanityQuery(request, dataset);
  },
});

async function createSitemap() {
  const response = await GET();
  expect(response.headers.get("content-type")).toContain("application/xml");
  const document = new DOMParser().parseFromString(
    await response.text(),
    "application/xml"
  );
  expect(document.documentElement.localName).toBe("urlset");
  return Array.from(document.querySelectorAll("url"), (element) => {
    const lastModified = element.querySelector("lastmod")?.textContent;
    return {
      url: element.querySelector("loc")?.textContent,
      lastModified: lastModified ? new Date(lastModified) : undefined,
    };
  });
}

let dataset: Record<string, unknown>[];

beforeEach(() => {
  dataset = [];
  requests.length = 0;
  failNext = false;
});

test("an empty CMS retains static routes without inventing modification dates", async () => {
  const entries = await createSitemap();
  expect(entries.map((entry) => entry.url)).toEqual(
    expect.arrayContaining([
      "https://example.com/en",
      "https://example.com/en/blog",
      "https://example.com/en/projects",
    ])
  );
  expect(entries.map((entry) => entry.url)).not.toContain(
    "https://example.com/en/resume"
  );
  expect(entries.every((entry) => entry.lastModified === undefined)).toBe(true);
  expect(requests).toHaveLength(1);
  const params = new URL(requests[0].url).searchParams;
  expect(params.get("perspective")).toBe("published");
  expect(params.has("resultSourceMap")).toBe(false);
});

test.each(pageRoutes)(
  "%s visibility can be hidden and restored independently for each language",
  async (route) => {
    const path = route === "home" ? "" : `/${route}`;
    const updatedAt = "2026-11-01T12:00:00Z";
    const document = {
      _id: `page-${route}-en`,
      _type: "page",
      route,
      language: "en",
      _updatedAt: updatedAt,
      seo: { noIndex: true },
    };
    dataset = [document];
    const hidden = (await createSitemap()).map((entry) => entry.url);
    expect(hidden).not.toContain(`https://example.com/en${path}`);
    expect(hidden).toContain(`https://example.com/ja${path}`);
    dataset = [{ ...document, seo: { noIndex: false } }];
    const restored = await createSitemap();
    expect(
      restored.find((entry) => entry.url === `https://example.com/en${path}`)
        ?.lastModified
    ).toEqual(new Date(updatedAt));
  }
);

test("hidden detail documents stay excluded while published translations and legal pages retain their paths", async () => {
  dataset = [
    {
      _type: "post",
      slug: { current: "visible-post" },
      language: "ja",
    },
    {
      _type: "project",
      slug: { current: "hidden-project" },
      language: "en",
      seo: { noIndex: true },
    },
    { _type: "legalPage", language: "en", slug: { current: "privacy" } },
    { _type: "legalPage", slug: { current: "missing-locale" } },
    { _type: "legalPage", language: "zh", slug: { current: "yinsi" } },
  ];
  const urls = (await createSitemap()).map((entry) => entry.url);
  expect(urls).toContain("https://example.com/ja/blog/visible-post");
  expect(urls).not.toContain("https://example.com/en/blog/visible-post");
  expect(urls).not.toContain("https://example.com/en/projects/hidden-project");
  expect(urls).not.toContain("https://example.com/en/legal");
  expect(urls).not.toContain("https://example.com/en/legal/missing-locale");
  expect(urls).toContain("https://example.com/en/legal/privacy");
  expect(urls).toContain("https://example.com/zh/legal/yinsi");
  expect(urls).not.toContain("https://example.com/zh/legal/privacy");
  expect(urls).not.toContain("https://example.com/ja/legal/privacy");
});

test("a failed CMS read returns a retryable response without a partial sitemap", async () => {
  failNext = true;
  const response = await GET();
  expect(response.status).toBe(503);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("Retry-After")).toBe("60");
  expect(await response.text()).not.toContain("<urlset");
  expect(requests).toHaveLength(1);
});

test("résumé detail and sitemap choose the same complete profile once per locale", async () => {
  const profile = {
    _type: "resume",
    _createdAt: "2026-02-01T00:00:00Z",
    language: "ja",
    firstName: "Sample",
    lastName: "Author",
  };
  const _updatedAt = "2026-07-01T00:00:00Z";
  dataset = [
    { ...profile, _id: "a", lastName: "" },
    { ...profile, _id: "d", _createdAt: "2026-04-01T00:00:00Z" },
    { ...profile, _id: "c" },
    { ...profile, _id: "b", _updatedAt },
    { ...profile, _id: "missing", language: "en", firstName: null },
    { ...profile, _id: "unsupported", language: "fr" },
  ];
  const matches = (await createSitemap()).filter((entry) =>
    entry.url?.endsWith("/resume")
  );
  expect(matches).toEqual([
    {
      url: "https://example.com/ja/resume",
      lastModified: new Date(_updatedAt),
    },
  ]);
  const query = parse(RESUME_QUERY);
  const select = async (locale: string) =>
    (await evaluate(query, { dataset, params: { locale } })).get();
  expect(await select("ja")).toMatchObject({ _id: "b" });
  expect(await select("en")).toBeNull();
});

test("reserved route segments stay out of the sitemap", async () => {
  dataset = [
    { _type: "post", language: "en", slug: { current: "opengraph-image" } },
    { _type: "project", language: "en", slug: { current: "opengraph-image" } },
    { _type: "legalPage", language: "en", slug: { current: "." } },
    { _type: "legalPage", language: "ja", slug: { current: ".." } },
  ];
  const entries = await createSitemap();
  expect(entries).toHaveLength(locales.length * pageRoutes.length);
});

test("the fixed page identity controls sitemap visibility regardless of creation order", async () => {
  dataset = [
    {
      _id: "page-home-en",
      _type: "page",
      route: "home",
      language: "en",
      _createdAt: "2026-01-01T00:00:00Z",
      seo: { noIndex: false },
    },
    {
      _id: "unrelated",
      _type: "page",
      route: "home",
      language: "en",
      _createdAt: "2025-02-01T00:00:00Z",
      seo: { noIndex: true },
    },
  ];
  expect((await createSitemap()).map((entry) => entry.url)).toContain(
    "https://example.com/en"
  );
});

test("sitemap encodes non-ASCII and XML-sensitive characters in slugs", async () => {
  dataset = [{ _type: "post", slug: { current: "夏 & 秋" }, language: "ja" }];
  const entries = await createSitemap();
  expect(entries.map((entry) => entry.url)).toContain(
    "https://example.com/ja/blog/%E5%A4%8F%20%26%20%E7%A7%8B"
  );
});
