import {
  contentPath,
  isContentSlug,
  localizedPath,
  routes,
} from "@repo/config/routes";
import { isLocale, locales } from "@repo/internationalization/locales";
import { pageRoutes } from "../content/pages";
import { SITEMAP_QUERY } from "../queries/sitemap";
import type { SITEMAP_QUERY_RESULT } from "../sanity.types";
import { sanityFetch } from "../server/fetch";

interface SitemapEntry {
  _updatedAt?: string | null;
  href: string;
}

function sectionPaths(data: SITEMAP_QUERY_RESULT) {
  const entries: SitemapEntry[] = [];
  for (const locale of locales) {
    // Use the same document selection as the reader pages.
    for (const route of pageRoutes) {
      const page = data.pages.find(
        (item) => item.language === locale && item.route === route
      );
      // These routes render a neutral shell even for an empty dataset.
      if (!page?.noIndex) {
        entries.push({
          href: localizedPath(locale, route === "home" ? "" : routes[route]),
          _updatedAt: page?._updatedAt,
        });
      }
    }
    const profile = data.resumes.find((item) => item.language === locale);
    if (profile) {
      entries.push({
        href: localizedPath(locale, routes.resume),
        _updatedAt: profile._updatedAt,
      });
    }
  }
  return entries;
}

export async function getSitemapPaths(): Promise<SitemapEntry[]> {
  const data = await sanityFetch(SITEMAP_QUERY, {
    operation: "sanity.sitemap",
    perspective: "published",
  });
  const entries = sectionPaths(data);
  const collections = [
    ["blog", data.posts],
    ["projects", data.projects],
    ["legal", data.legalPages],
  ] as const;
  for (const [collection, documents] of collections) {
    for (const { language, slug, _updatedAt } of documents) {
      if (isLocale(language) && isContentSlug(collection, slug)) {
        entries.push({
          href: contentPath(language, collection, slug),
          _updatedAt,
        });
      }
    }
  }
  return entries;
}
