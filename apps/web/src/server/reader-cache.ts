import {
  localizedPath,
  openGraphImageSuffix,
  routes,
} from "@repo/config/routes";
import type { APIContext } from "astro";

const blog = localizedPath("[locale]", routes.blog);
const projects = localizedPath("[locale]", routes.projects);
const detailPages = new Set([`${blog}/[slug]`, `${projects}/[slug]`]);

export const readerPages = new Set([
  localizedPath("[locale]", routes.home),
  blog,
  projects,
  ...detailPages,
  `${localizedPath("[locale]", routes.legal)}/[slug]`,
  localizedPath("[locale]", routes.resume),
]);

function edgeLifetime(path: string, card: boolean) {
  if (
    process.env.READER_CACHE_TTL !== "extended" ||
    !process.env.SANITY_REVALIDATE_SECRET
  ) {
    return card ? 3600 : 60;
  }
  return card || detailPages.has(path) ? 86_400 : 3600;
}

/** Cloudflare serves hits before the Worker runs. Never share a preview variant. */
export function cacheReaderResponse(
  { cache, locals, request, routePattern, url }: APIContext,
  response: Response,
  tags: string[]
) {
  const card = routePattern.endsWith(openGraphImageSuffix);
  const path = card
    ? routePattern.slice(0, -openGraphImageSuffix.length)
    : routePattern;
  // Workers Cache drops excess tags. Reserve Astro's path and version tags.
  if (tags.length === 0 || tags.length > 998) {
    return;
  }
  if (!cache?.enabled || !readerPages.has(path) || locals.preview) {
    return;
  }
  if (
    request.method !== "GET" ||
    request.headers.has("Authorization") ||
    url.search
  ) {
    return;
  }
  if (
    response.status !== 200 ||
    response.headers.has("Set-Cookie") ||
    response.headers.has("Cache-Control")
  ) {
    return;
  }

  // The localized URL determines the language, including on the first visit.
  const cookie = request.headers.get("Cookie");
  if (cookie !== null && cookie !== `locale=${locals.locale}`) {
    return;
  }

  response.headers.append("Vary", "Cookie");
  response.headers.set("Cache-Control", "no-cache");
  cache.set({
    maxAge: edgeLifetime(path, card),
    swr: card ? 60 : 30,
    tags,
  });
}
