import { createContext } from "astro/middleware";
import { afterEach, expect, test, vi } from "vitest";
import { cacheReaderResponse } from "@/server/reader-cache";

afterEach(() => vi.unstubAllEnvs());

function policy(routePattern: string, tags = ["s1:post"]) {
  const context = createContext({
    request: new Request("https://example.org/en"),
    defaultLocale: "en",
  });
  const policies: unknown[] = [];
  Object.assign(context, { routePattern });
  Object.assign(context.cache, {
    enabled: true,
    set(options: unknown) {
      policies.push(options);
    },
  });
  cacheReaderResponse(context, new Response(), tags);
  return policies;
}

test.each([
  ["/[locale]", 3600],
  ["/[locale]/blog", 3600],
  ["/[locale]/projects", 3600],
  ["/[locale]/legal/[slug]", 3600],
  ["/[locale]/resume", 3600],
  ["/[locale]/blog/[slug]", 86_400],
  ["/[locale]/projects/[slug]", 86_400],
] as const)(
  "extended caching is opt-in for %s and its card",
  (path, maxAge) => {
    vi.stubEnv("READER_CACHE_TTL", "extended");
    vi.stubEnv("SANITY_REVALIDATE_SECRET", undefined);
    const tags = ["s1:post"];
    expect(policy(path)).toEqual([{ maxAge: 60, swr: 30, tags }]);
    vi.stubEnv("SANITY_REVALIDATE_SECRET", "fixture");
    expect(policy(path)).toEqual([{ maxAge, swr: 30, tags }]);
    expect(policy(`${path}/opengraph-image`)).toEqual([
      { maxAge: 86_400, swr: 60, tags },
    ]);
    vi.stubEnv("READER_CACHE_TTL", "short");
    expect(policy(path)).toEqual([{ maxAge: 60, swr: 30, tags }]);
    expect(policy(`${path}/opengraph-image`)).toEqual([
      { maxAge: 3600, swr: 60, tags },
    ]);
  }
);

test("never cache incomplete dependency sets or non-reader routes", () => {
  expect(policy("/[locale]", [])).toEqual([]);
  expect(
    policy(
      "/[locale]",
      Array.from({ length: 999 }, (_, i) => `s1:${i}`)
    )
  ).toEqual([]);
  expect(policy("/[locale]/files/[...path]")).toEqual([]);
  expect(policy("/studio")).toEqual([]);
  expect(policy("/api/sanity/revalidate")).toEqual([]);
});
