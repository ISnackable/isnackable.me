import { defaultLocale, type Locale } from "@repo/internationalization/locales";
import type { PageRoute } from "../content/pages";
import { cachedSanity } from "../live";
import {
  LEGAL_CARD_QUERY,
  PAGE_CARD_QUERY,
  POST_CARD_QUERY,
  PROJECT_CARD_QUERY,
  RESUME_CARD_QUERY,
} from "../queries/social";

const entryQueries = {
  legal: LEGAL_CARD_QUERY,
  post: POST_CARD_QUERY,
  project: PROJECT_CARD_QUERY,
};
const published = { perspective: "published", stega: false } as const;

export const social = {
  async page(route: PageRoute, locale: Locale) {
    const { data } = await cachedSanity({
      ...published,
      operation: "sanity.page.card",
      query: PAGE_CARD_QUERY,
      params: { route, locale },
    });
    return data;
  },

  async entry(kind: keyof typeof entryQueries, slug: string, locale: Locale) {
    const { data } = await cachedSanity({
      ...published,
      operation: "sanity.entry.card",
      query: entryQueries[kind],
      params: { slug, locale, defaultLocale },
    });
    return data;
  },

  async resume(locale: Locale) {
    const { data } = await cachedSanity({
      ...published,
      operation: "sanity.resume.card",
      query: RESUME_CARD_QUERY,
      params: { locale },
    });
    return data;
  },
};
