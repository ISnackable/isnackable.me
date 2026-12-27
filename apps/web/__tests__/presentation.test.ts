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

function resolverFor(type: string) {
  const locations = resolve?.locations;
  const resolver =
    locations && typeof locations !== "function" ? locations[type] : undefined;
  if (!resolver || !("resolve" in resolver)) {
    throw new Error(`Missing Studio location resolver for ${type}`);
  }
  return resolver;
}

test("Studio reads the résumé display name and still links an unnamed résumé", () => {
  const resume = resolverFor("resume");
  expect(resume.select.displayName).toBe("displayName");
  expect(
    resume.resolve({ language: "ja", displayName: "Akira" })?.locations
  ).toEqual([{ title: "Akira", href: "/preview/ja/resume" }]);
  expect(resume.resolve({ language: "en" })?.locations?.[0].title).toBe(
    "Resume"
  );
  expect(resume.resolve(null)).toEqual({ locations: [] });
});

test("page titles fall back to the selected route label", () => {
  const page = resolverFor("page");
  expect(
    page.resolve({ language: "en", route: "home", title: "" })?.locations
  ).toEqual([{ title: "Home", href: "/preview/en" }]);
  expect(
    page.resolve({ language: "zh", route: "projects", title: "项目" })
      ?.locations
  ).toEqual([{ title: "项目", href: "/preview/zh/projects" }]);
  expect(page.resolve({ language: "en", route: "missing" })).toEqual({
    locations: [],
  });
});

test.each([
  ["post", "blog"],
  ["project", "projects"],
  ["legalPage", "legal"],
] as const)(
  "Studio's %s links match the reader with raw slugs",
  (type, collection) => {
    const { resolve: locate } = resolverFor(type);
    const slug = "夏 / C++ 50%";
    const document = { slug, title: "Sample", language: "ja" };
    expect(locate(document)?.locations?.[0].href).toBe(
      readerHref(contentPath("ja", collection, slug), "drafts")
    );
    expect(locate({ ...document, title: "" })?.locations?.[0].title).toBe(
      "Untitled"
    );
    expect(locate({ ...document, language: null })).toEqual({ locations: [] });
    expect(locate({ ...document, slug: "" })).toEqual({ locations: [] });
  }
);
