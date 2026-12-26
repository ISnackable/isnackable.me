import {
  contentPath,
  isContentSlug,
  localizedPath,
  routes,
} from "@repo/config/routes";
import {
  defaultLocale,
  isLocale,
  locales,
} from "@repo/internationalization/locales";
import { pageRoutes } from "../content/pages";
import { cachedSanity } from "../live";
import { SITEMAP_QUERY } from "../queries/sitemap";
import type { SITEMAP_QUERY_RESULT } from "../sanity.types";
import type { SitemapEntry } from "../types";

function sectionPaths(data: SITEMAP_QUERY_RESULT) {
  const entries: SitemapEntry[] = [];
  for (const locale of locales) {
    // Use the same first document as the page and résumé detail queries.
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

export const sitemap = {
  async getPaths(): Promise<SitemapEntry[]> {
    const { data } = await cachedSanity({
      operation: "sanity.sitemap",
      query: SITEMAP_QUERY,
      perspective: "published",
      stega: false,
    });
    const entries = sectionPaths(data);
    const collections = [
      ["blog", data.posts],
      ["projects", data.projects],
      ["legal", data.legalPages],
    ] as const;
    for (const [collection, documents] of collections) {
      for (const { language, slug, _updatedAt } of documents) {
        const locale =
          collection === "legal" ? (language ?? defaultLocale) : language;
        if (isLocale(locale) && isContentSlug(collection, slug)) {
          entries.push({
            href: contentPath(locale, collection, slug),
            _updatedAt,
          });
        }
      }
    }
    return entries;
  },
};
