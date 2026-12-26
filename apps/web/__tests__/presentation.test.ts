import { previewUrl, resolve } from "@repo/cms/studio/presentation";
import { contentPath } from "@repo/config/routes";
import { expect, test } from "vitest";
import { readerHref } from "@/lib/routes";

test("Studio starts inside preview and resolves only preview routes", () => {
  expect(previewUrl.initial).toBe("/preview/en");
  expect(previewUrl.previewMode.enable).toBe("/preview/enable");
  expect(resolve?.mainDocuments?.map(({ route }) => route)).toEqual([
    "/preview/:locale",
    "/preview/:locale/blog",
    "/preview/:locale/projects",
    "/preview/:locale/resume",
    "/preview/:locale/blog/:slug",
    "/preview/:locale/projects/:slug",
    "/preview/:locale/legal/:slug",
  ]);
});

test.each([
  ["post", "blog"],
  ["project", "projects"],
  ["legalPage", "legal"],
] as const)(
  "Studio's %s links match the reader with raw slugs",
  (type, collection) => {
    const locations = resolve?.locations;
    const target =
      locations && typeof locations !== "function"
        ? locations[type]
        : undefined;
    if (!(target && "resolve" in target)) {
      throw new Error("Expected a document location resolver");
    }
    const { resolve: locate } = target;
    const slug = "夏 / C++ 50%";
    const document = { slug, title: "Sample", language: "ja" };
    expect(locate(document)?.locations?.[0].href).toBe(
      readerHref(contentPath("ja", collection, slug), "drafts")
    );
    expect(locate({ ...document, language: null })).toEqual({ locations: [] });
    expect(locate({ ...document, slug: "" })).toEqual({ locations: [] });
  }
);
