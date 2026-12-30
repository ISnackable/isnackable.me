import { resolveSiteSettings } from "@repo/cms/content/site";
import { getLegalLinks, selectLegalLinks } from "@repo/cms/data/navigation";
import { getSettings } from "@repo/cms/data/settings";
import type {
  LEGAL_LINKS_QUERY_RESULT,
  SETTINGS_QUERY_RESULT,
} from "@repo/cms/sanity.types";
import type { Locale } from "@repo/internationalization/locales";
import { createWebMetadata, type SeoRoute } from "@/server/seo/page-metadata";

// Resolve dependencies before Astro starts streaming and commits cache headers.
export async function getReaderPage(
  locale: Locale,
  route: Exclude<SeoRoute, { slug: string }>
) {
  const [document, legal, meta] = await Promise.all([
    getSettings(),
    getLegalLinks(locale).catch(() => ({ language: locale, pages: [] })),
    createWebMetadata(route, locale),
  ]);
  return { site: resolveSiteSettings(document), legal, meta };
}

interface EntryLayout {
  settings: SETTINGS_QUERY_RESULT;
  legalLinks: LEGAL_LINKS_QUERY_RESULT;
}

// Public entries and SEO share one request-scoped query. Previews fetch published
// metadata in parallel, keeping draft settings out of the document head.
export async function getReaderEntry<T extends EntryLayout>(
  locale: Locale,
  route: Extract<SeoRoute, { slug: string }>,
  read: (slug: string, locale: Locale) => Promise<T | null>
) {
  const [entry, meta] = await Promise.all([
    read(route.slug, locale),
    createWebMetadata(route, locale),
  ]);
  if (!entry) {
    return null;
  }
  const site = resolveSiteSettings(entry.settings);
  const legal = selectLegalLinks(entry.legalLinks, locale);
  return { entry, layout: { site, legal, meta } };
}
