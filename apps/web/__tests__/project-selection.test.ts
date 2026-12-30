import {
  PROJECT_QUERY,
  PROJECTS_INDEX_QUERY,
  PROJECTS_META_QUERY,
} from "@repo/cms/queries/projects";
import { evaluate, parse } from "groq-js";
import { expect, test } from "vitest";

test("older featured projects survive the homepage limit alongside legacy records without a featured flag", async () => {
  const dataset = [
    {
      _id: "featured",
      _type: "project",
      language: "en",
      slug: { current: "featured" },
      date: "2024-01-01",
      featured: true,
    },
    ...[1, 2, 3].map((index) => ({
      _id: `recent-${index}`,
      _type: "project",
      language: "en",
      slug: { current: `recent-${index}` },
      date: `2026-01-0${index}`,
    })),
    {
      _id: "hidden",
      _type: "project",
      language: "en",
      slug: { current: "hidden" },
      date: "2026-11-01",
      featured: true,
      seo: { noIndex: true },
    },
    {
      _id: "translation",
      _type: "project",
      language: "ja",
      slug: { current: "translation" },
      date: "2026-11-01",
      featured: true,
    },
    { _id: "missing-slug", _type: "project", language: "en", featured: true },
  ];
  const params = { locale: "en", limit: 2 };
  const result = await (
    await evaluate(parse(PROJECTS_META_QUERY, { params }), { dataset, params })
  ).get();
  expect(result.map((project: { _id: string }) => project._id)).toEqual([
    "featured",
    "recent-3",
  ]);

  const detail = await (
    await evaluate(parse(PROJECT_QUERY), {
      dataset,
      params: { locale: "en", defaultLocale: "en", slug: "recent-3" },
    })
  ).get();
  expect(detail.related.map((project: { _id: string }) => project._id)).toEqual(
    ["featured", "recent-2"]
  );
});

test("the projects directory includes older projects beyond 50 and excludes hidden entries", async () => {
  const dataset = Array.from({ length: 52 }, (_, index) => ({
    _id: `project-${String(index).padStart(2, "0")}`,
    _type: "project",
    slug: { current: `project-${index}` },
    language: "en",
    seo: { noIndex: index === 0 },
  }));
  const params = { locale: "en", start: 48, end: 60 };
  const result = await (
    await evaluate(parse(PROJECTS_INDEX_QUERY, { params }), { dataset, params })
  ).get();
  expect(result.total).toBe(51);
  expect(result.items.map((item: { _id: string }) => item._id)).toEqual([
    "project-49",
    "project-50",
    "project-51",
  ]);
});
