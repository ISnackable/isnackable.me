import { client } from "@repo/cms/client";
import { blog } from "@repo/cms/data/blog";
import { legal } from "@repo/cms/data/legal";
import { pages } from "@repo/cms/data/pages";
import { projects } from "@repo/cms/data/projects";
import { resume } from "@repo/cms/data/resume";
import { expect, test } from "vitest";
import { evaluateSanityQuery } from "./fixtures/sanity-query";

test.each([
  { name: "blog post", get: () => blog.getPost("entry", "en"), empty: null },
  { name: "project", get: () => projects.getPost("entry", "en"), empty: null },
  {
    name: "localized legal page",
    get: () => legal.getPost("entry", "ja"),
    empty: null,
  },
  { name: "résumé", get: () => resume.get("en"), empty: null },
  { name: "homepage", get: () => pages.get("home", "en"), empty: null },
  {
    name: "blog search",
    get: () => blog.getIndex("en", { page: 2, q: "Astro", tag: "" }),
    empty: { posts: [], tags: [], total: 0 },
  },
  { name: "recent posts", get: () => blog.getLatestPosts("en", 3), empty: [] },
  { name: "project list", get: () => projects.getMeta("en", 50), empty: [] },
])(
  "$name distinguishes an empty dataset from a failed read",
  async ({ get, empty }) => {
    let reads = 0;
    client.config({
      resolveFetch: () => (input, init) => {
        reads++;
        if (reads === 1) {
          return evaluateSanityQuery(new Request(input, init), []);
        }
        return Promise.resolve(
          Response.json({ error: "CMS rejected query" }, { status: 400 })
        );
      },
    });
    await expect(get()).resolves.toEqual(empty);
    expect(reads).toBe(1);
    await expect(get()).rejects.toMatchObject({ statusCode: 400 });
  }
);
