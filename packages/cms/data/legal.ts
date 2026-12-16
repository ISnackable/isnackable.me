import { defaultLocale, type Locale } from "@repo/internationalization/locales";
import { stegaClean } from "@sanity/client/stega";
import { cachedSanity, type FetchOptions } from "../live";
import { cleanArticleModules } from "../modules/presentation";
import { LEGAL_PAGE_QUERY } from "../queries/legal";
import type { LEGAL_PAGE_QUERY_RESULT } from "../sanity.types";

export const legal = {
  async getPost(
    slug: string,
    locale: Locale,
    options?: FetchOptions
  ): Promise<LEGAL_PAGE_QUERY_RESULT> {
    const { data } = await cachedSanity({
      ...options,
      operation: "sanity.legal.page",
      query: LEGAL_PAGE_QUERY,
      params: { slug, locale, defaultLocale },
    });
    return data
      ? {
          ...data,
          content: cleanArticleModules(data.content),
          translations: stegaClean(data.translations),
        }
      : null;
  },
};
