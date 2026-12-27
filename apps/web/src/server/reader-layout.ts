import { resolveSiteSettings } from "@repo/cms/content/site";
import { getLegalLinks } from "@repo/cms/data/navigation";
import { getSettings } from "@repo/cms/data/settings";
import type { Locale } from "@repo/internationalization/locales";
import { createWebMetadata, type SeoRoute } from "@/server/seo/page-metadata";

export async function getReaderLayout(locale: Locale) {
  const [document, legal] = await Promise.all([
    getSettings(),
    getLegalLinks(locale).catch(() => ({ language: locale, pages: [] })),
  ]);
  return { site: resolveSiteSettings(document), legal };
}

// Await in page frontmatter. Astro may return the streaming response before
// nested components finish, so the layout must already have all dependencies.
export async function getReaderPage(locale: Locale, route: SeoRoute) {
  const [layout, meta] = await Promise.all([
    getReaderLayout(locale),
    createWebMetadata(route, locale),
  ]);
  return { ...layout, meta };
}
