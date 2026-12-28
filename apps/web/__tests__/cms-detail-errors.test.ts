import { getBlogIndex, getLatestPosts, getPost } from "@repo/cms/data/blog";
import { getLegalPage } from "@repo/cms/data/legal";
import { getPage } from "@repo/cms/data/pages";
import { getFeaturedProjects, getProject } from "@repo/cms/data/projects";
import { getResume } from "@repo/cms/data/resume";
import { sanityClient } from "@repo/cms/server/client";
import { expect, test } from "vitest";
import { evaluateSanityQuery } from "./fixtures/sanity-query";

test.each([
  { name: "blog post", get: () => getPost("entry", "en"), empty: null },
  { name: "project", get: () => getProject("entry", "en"), empty: null },
  {
    name: "localized legal page",
    get: () => getLegalPage("entry", "ja"),
    empty: null,
  },
  { name: "résumé", get: () => getResume("en"), empty: null },
  { name: "homepage", get: () => getPage("home", "en"), empty: null },
  {
    name: "blog search",
    get: () => getBlogIndex("en", { page: 2, q: "Astro", tag: "" }),
    empty: { posts: [], tags: [], total: 0 },
  },
  { name: "recent posts", get: () => getLatestPosts("en", 3), empty: [] },
  { name: "project list", get: () => getFeaturedProjects("en", 50), empty: [] },
])(
  "$name distinguishes an empty dataset from a failed read",
  async ({ get, empty }) => {
    let reads = 0;
    sanityClient.config({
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
