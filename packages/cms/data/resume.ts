import { stegaClean } from "@sanity/client/stega";
import type { ResumeData } from "../content/resume";
import { cachedSanity, type FetchOptions } from "../live";
import { RESUME_LANGUAGES_QUERY, RESUME_QUERY } from "../queries/resume";
import type { RESUME_LANGUAGES_QUERY_RESULT } from "../sanity.types";

import { enabled } from "./enabled";

export const resume = {
  getLanguages: async (
    options?: FetchOptions
  ): Promise<RESUME_LANGUAGES_QUERY_RESULT> => {
    if (!enabled) {
      return [];
    }
    try {
      const { data } = await cachedSanity({
        ...options,
        query: RESUME_LANGUAGES_QUERY,
      });
      return stegaClean(data ?? []);
    } catch {
      return [];
    }
  },
  /**
   * Fetches the resume document for a given locale.
   * Pass `stega: false` for metadata so overlay characters never leak
   * into `<head>` tags.
   */
  get: async (
    locale: string,
    options?: FetchOptions
  ): Promise<ResumeData | null> => {
    if (!enabled) {
      return null;
    }

    const { data } = await cachedSanity({
      ...options,
      query: RESUME_QUERY,
      params: { locale },
    });
    return data;
  },
};
