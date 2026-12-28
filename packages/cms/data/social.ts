import type { Locale } from "@repo/internationalization/locales";
import type { PageRoute } from "../content/pages";
import {
  LEGAL_CARD_QUERY,
  PAGE_CARD_QUERY,
  POST_CARD_QUERY,
  PROJECT_CARD_QUERY,
  RESUME_CARD_QUERY,
} from "../queries/social";
import { sanityFetch } from "../server/fetch";

const entryQueries = {
  legal: LEGAL_CARD_QUERY,
  post: POST_CARD_QUERY,
  project: PROJECT_CARD_QUERY,
};

export function getPageCard(route: PageRoute, locale: Locale) {
  return sanityFetch(PAGE_CARD_QUERY, {
    operation: "sanity.page.card",
    params: { route, locale },
    perspective: "published",
  });
}

export function getEntryCard(
  kind: keyof typeof entryQueries,
  slug: string,
  locale: Locale
) {
  return sanityFetch(entryQueries[kind], {
    operation: "sanity.entry.card",
    params: { slug, locale },
    perspective: "published",
  });
}

export function getResumeCard(locale: Locale) {
  return sanityFetch(RESUME_CARD_QUERY, {
    operation: "sanity.resume.card",
    params: { locale },
    perspective: "published",
  });
}
