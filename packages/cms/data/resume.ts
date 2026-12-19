import { stegaClean } from "@sanity/client/stega";
import { cachedSanity, type FetchOptions } from "../live";
import { RESUME_LANGUAGES_QUERY, RESUME_QUERY } from "../queries/resume";
import type {
  RESUME_LANGUAGES_QUERY_RESULT,
  RESUME_QUERY_RESULT,
} from "../sanity.types";

export type ResumeData = NonNullable<RESUME_QUERY_RESULT>;

export const resume = {
  getLanguages: async (
    options?: FetchOptions
  ): Promise<RESUME_LANGUAGES_QUERY_RESULT> => {
    try {
      const { data } = await cachedSanity({
        ...options,
        operation: "sanity.resume.languages",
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
  ): Promise<RESUME_QUERY_RESULT> => {
    const { data } = await cachedSanity({
      ...options,
      operation: "sanity.resume",
      query: RESUME_QUERY,
      params: { locale },
    });
    return data;
  },
};
