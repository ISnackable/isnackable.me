import type { APIContext } from "astro";

export const portfolioTag = "portfolio";
export const readerPages = new Set([
  "/[locale]",
  "/[locale]/blog",
  "/[locale]/blog/[slug]",
  "/[locale]/projects",
  "/[locale]/projects/[slug]",
  "/[locale]/legal/[slug]",
  "/[locale]/resume",
]);

/** Cloudflare serves hits before the Worker runs. Never share a preview variant. */
export function cacheReaderResponse(
  { cache, locals, request, routePattern, url }: APIContext,
  response: Response
) {
  const card = routePattern.endsWith("/opengraph-image");
  const path = card
    ? routePattern.slice(0, -"/opengraph-image".length)
    : routePattern;
  if (
    !(cache?.enabled && readerPages.has(path)) ||
    request.method !== "GET" ||
    request.headers.has("Authorization") ||
    url.search ||
    locals.draft ||
    response.status !== 200 ||
    response.headers.has("Set-Cookie") ||
    response.headers.has("Cache-Control")
  ) {
    return;
  }

  // Only share a known locale cookie or an anonymous card. The first page
  // visit and language changes must set a cookie. Other cookies are private.
  const cookie = request.headers.get("Cookie");
  if (cookie !== `locale=${locals.locale}` && !(card && cookie === null)) {
    return;
  }

  response.headers.append("Vary", "Cookie");
  response.headers.set("Cache-Control", "no-cache");
  cache.set({
    maxAge: card ? 3600 : 60,
    swr: card ? 60 : 30,
    tags: [portfolioTag],
  });
}
