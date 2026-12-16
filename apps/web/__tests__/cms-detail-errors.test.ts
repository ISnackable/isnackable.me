import { blog } from "@repo/cms/data/blog";
import { legal } from "@repo/cms/data/legal";
import { pages } from "@repo/cms/data/pages";
import { projects } from "@repo/cms/data/projects";
import { resume } from "@repo/cms/data/resume";
import { evaluate, parse } from "groq-js";
import { expect, test, vi } from "vitest";

const { fetch } = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock("@repo/cms/client", () => ({ client: { fetch } }));

async function emptyDataset(query: string, params: Record<string, unknown>) {
  const result = await evaluate(parse(query, { params }), {
    dataset: [],
    params,
  });
  return result.get();
}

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
    fetch.mockClear();
    fetch.mockImplementationOnce(emptyDataset);
    await expect(get()).resolves.toEqual(empty);
    expect(fetch).toHaveBeenCalledTimes(1);

    const timeout = new Error("CMS timeout");
    fetch.mockRejectedValueOnce(timeout);
    await expect(get()).rejects.toBe(timeout);
  }
);
