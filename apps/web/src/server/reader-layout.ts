import { resolveSiteSettings } from "@repo/cms/content/site";
import { getLegalLinks } from "@repo/cms/data/navigation";
import { settings } from "@repo/cms/data/settings";
import type { Locale } from "@repo/internationalization/locales";

export async function getReaderLayout(locale: Locale) {
  const [document, legal] = await Promise.all([
    settings.get(),
    getLegalLinks(locale).catch(() => ({ language: locale, pages: [] })),
  ]);
  return { site: resolveSiteSettings(document), legal };
}
