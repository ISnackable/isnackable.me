import type { Locale } from "@repo/internationalization/locales";
import { sanityFetch } from "../live";
import { LEGAL_PAGE_QUERY } from "../queries/legal";

export function getLegalPage(
  slug: string,
  locale: Locale,
  perspective?: "published"
) {
  return sanityFetch(LEGAL_PAGE_QUERY, {
    operation: "sanity.legal.page",
    params: { slug, locale },
    perspective,
  });
}
