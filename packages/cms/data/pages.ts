import type { Locale } from "@repo/internationalization/locales";
import type { PageRoute } from "../content/pages";
import { PAGE_QUERY } from "../queries/pages";
import { sanityFetch } from "../server/fetch";

export function getPage(
  route: PageRoute,
  locale: Locale,
  perspective?: "published"
) {
  return sanityFetch(PAGE_QUERY, {
    operation: "sanity.page",
    params: { route, locale },
    perspective,
  });
}
