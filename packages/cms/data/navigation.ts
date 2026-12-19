import { isContentSlug } from "@repo/config/routes";
import { defaultLocale, type Locale } from "@repo/internationalization/locales";
import { stegaClean } from "@sanity/client/stega";
import { cachedSanity } from "../live";
import { LEGAL_LINKS_QUERY } from "../queries/navigation";
import type { LEGAL_LINKS_QUERY_RESULT } from "../sanity.types";

export function selectLegalLinks(
  links: LEGAL_LINKS_QUERY_RESULT,
  locale: Locale
) {
  const valid = stegaClean(links).filter(({ slug }) =>
    isContentSlug("legal", slug)
  );
  const language = valid.some((page) => page.language === locale)
    ? locale
    : defaultLocale;
  return {
    language,
    pages: valid.filter((page) => page.language === language),
  };
}

export async function getLegalLinks(locale: Locale) {
  const { data } = await cachedSanity({
    operation: "sanity.legal.links",
    query: LEGAL_LINKS_QUERY,
    params: { locale, defaultLocale },
  });
  return selectLegalLinks(data, locale);
}
