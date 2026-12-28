import { isContentSlug } from "@repo/config/routes";
import { defaultLocale, type Locale } from "@repo/internationalization/locales";
import { LEGAL_LINKS_QUERY } from "../queries/navigation";
import type { LEGAL_LINKS_QUERY_RESULT } from "../sanity.types";
import { sanityFetch } from "../server/fetch";

export function selectLegalLinks(
  links: LEGAL_LINKS_QUERY_RESULT,
  locale: Locale
) {
  const valid = links.filter(({ slug }) => isContentSlug("legal", slug));
  const language = valid.some((page) => page.language === locale)
    ? locale
    : defaultLocale;
  return {
    language,
    pages: valid.filter((page) => page.language === language),
  };
}

export async function getLegalLinks(locale: Locale) {
  const data = await sanityFetch(LEGAL_LINKS_QUERY, {
    operation: "sanity.legal.links",
    params: { locale, defaultLocale },
  });
  return selectLegalLinks(data, locale);
}
