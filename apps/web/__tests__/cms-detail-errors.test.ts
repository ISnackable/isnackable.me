import { blog } from "@repo/cms/data/blog";
import { legal } from "@repo/cms/data/legal";
import { projects } from "@repo/cms/data/projects";
import { resume } from "@repo/cms/data/resume";
import { expect, test, vi } from "vitest";

const { cachedSanity } = vi.hoisted(() => ({ cachedSanity: vi.fn() }));
vi.mock("@repo/cms/data/enabled", () => ({ enabled: true }));
vi.mock("@repo/cms/live", () => ({
  cachedSanity,
  getDynamicFetchOptions: async () => ({
    perspective: "published",
    stega: false,
  }),
}));

test.each([
  { name: "blog", get: () => blog.getPost("entry", "en") },
  { name: "projects", get: () => projects.getPost("entry", "en") },
  { name: "legal", get: () => legal.getPost("entry", "en") },
  { name: "résumé", get: () => resume.get("en") },
])(
  "$name distinguishes unavailable content from a missing document",
  async ({ get }) => {
    cachedSanity.mockResolvedValueOnce({ data: null });
    await expect(get()).resolves.toBeNull();

    const timeout = new Error("CMS timeout");
    cachedSanity.mockRejectedValueOnce(timeout);
    await expect(get()).rejects.toBe(timeout);
  }
);
