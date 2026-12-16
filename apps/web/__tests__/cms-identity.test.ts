import { LOCALIZED_IDENTITY_CONFLICT_QUERY } from "@repo/cms/schemas/utils/identity";
import { SLUG_CONFLICT_QUERY } from "@repo/cms/schemas/utils/slug";
import { contentPath, isContentSlug } from "@repo/config/routes";
import { evaluate, parse } from "groq-js";
import { expect, test } from "vitest";
import { getContentSlug } from "../src/lib/routes";

test.each(["blog", "projects", "legal"] as const)(
  "the %s slug validator rejects URL dot segments and preserves raw slugs",
  (collection) => {
    expect(isContentSlug(collection, "")).toBe(false);
    expect(isContentSlug(collection, ".")).toBe(false);
    expect(isContentSlug(collection, "..")).toBe(false);
    const slug = "夏 & C++/50% %2F";
    expect(isContentSlug(collection, slug)).toBe(true);
    const path = contentPath("ja", collection, slug);
    expect(getContentSlug(new Request(`https://example.com${path}`))).toBe(
      slug
    );
  }
);

test("only blog and project indexes have a static opengraph-image route", () => {
  expect(isContentSlug("blog", "opengraph-image")).toBe(false);
  expect(isContentSlug("projects", "opengraph-image")).toBe(false);
  expect(isContentSlug("legal", "opengraph-image")).toBe(true);
});

test("slug conflicts match other drafts and publications in the same collection and language", async () => {
  const params = {
    type: "post",
    published: "source",
    draft: "drafts.source",
    language: "ja",
    defaultLocale: "en",
    slug: "sample",
  };
  const document = {
    _type: "post",
    language: "ja",
    slug: { current: "sample" },
  };
  const dataset = [
    { ...document, _id: params.published },
    { ...document, _id: params.draft },
    { ...document, _id: "translation", language: "en" },
    { ...document, _id: "project", _type: "project" },
    { ...document, _id: "versions.release.source" },
  ];
  const query = parse(SLUG_CONFLICT_QUERY, { params });
  expect(await (await evaluate(query, { dataset, params })).get()).toBe(0);
  dataset.push({ ...document, _id: "drafts.conflict" });
  expect(await (await evaluate(query, { dataset, params })).get()).toBe(1);
});

test("a résumé can have a translation and its own draft but no other profile in the same language", async () => {
  const params = {
    type: "resume",
    published: "source",
    draft: "drafts.source",
    language: "en",
    route: null,
  };
  const dataset = [
    { _id: params.published, _type: "resume", language: "en" },
    { _id: params.draft, _type: "resume", language: "en" },
    { _id: "translation", _type: "resume", language: "ja" },
    { _id: "versions.preview.source", _type: "resume", language: "en" },
    { _id: "unrelated", _type: "page", language: "en" },
  ];
  const query = parse(LOCALIZED_IDENTITY_CONFLICT_QUERY, { params });
  expect(await (await evaluate(query, { dataset, params })).get()).toBe(0);
  dataset.push({ _id: "duplicate", _type: "resume", language: "en" });
  expect(await (await evaluate(query, { dataset, params })).get()).toBe(1);
});
