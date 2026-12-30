import { defaultLocale, type Locale } from "@repo/internationalization/locales";
import { LEGAL_PAGE_QUERY } from "../queries/legal";
import { sanityFetch } from "../server/fetch";

export function getLegalPage(
  slug: string,
  locale: Locale,
  perspective?: "published"
) {
  return sanityFetch(LEGAL_PAGE_QUERY, {
    operation: "sanity.legal.page",
    params: { slug, locale, defaultLocale },
    perspective,
  });
}
