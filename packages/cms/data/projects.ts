import { stegaClean } from "@sanity/client/stega";
import { cachedSanity, type FetchOptions } from "../live";
import { cleanArticleModules } from "../modules/presentation";

import { PROJECT_QUERY, PROJECTS_META_QUERY } from "../queries/projects";
import type {
  PROJECT_QUERY_RESULT,
  PROJECTS_META_QUERY_RESULT,
} from "../sanity.types";

import { enabled } from "./enabled";

export const projects = {
  /** Latest projects for a locale, sorted featured-first then by date. */
  getMeta: async (
    locale: string,
    limit: number
  ): Promise<PROJECTS_META_QUERY_RESULT> => {
    if (!enabled) {
      return [];
    }

    try {
      const { data } = await cachedSanity({
        query: PROJECTS_META_QUERY,
        params: { locale, limit },
      });
      return data ?? [];
    } catch {
      return [];
    }
  },

  getPost: async (
    slug: string,
    locale: string,
    options?: FetchOptions
  ): Promise<PROJECT_QUERY_RESULT | null> => {
    if (!enabled) {
      return null;
    }

    const { data } = await cachedSanity({
      ...options,
      query: PROJECT_QUERY,
      params: { slug, locale },
    });
    return data
      ? {
          ...data,
          status: stegaClean(data.status),
          content: cleanArticleModules(data.content),
          translations: stegaClean(data.translations),
        }
      : null;
  },
};
