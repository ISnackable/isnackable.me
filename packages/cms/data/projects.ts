import { stegaClean } from "@sanity/client/stega";
import { cachedSanity, type FetchOptions } from "../live";
import { cleanArticleModules } from "../modules/presentation";

import {
  PROJECT_QUERY,
  PROJECTS_INDEX_QUERY,
  PROJECTS_META_QUERY,
} from "../queries/projects";
import type {
  PROJECT_QUERY_RESULT,
  PROJECTS_META_QUERY_RESULT,
} from "../sanity.types";

export const projectsPerPage = 12;

export const projects = {
  async getIndex(locale: string, page: number) {
    const start = (page - 1) * projectsPerPage;
    const { data } = await cachedSanity({
      operation: "sanity.projects.index",
      query: PROJECTS_INDEX_QUERY,
      params: { locale, start, end: start + projectsPerPage },
    });
    return data;
  },

  /** Latest projects for a locale, sorted featured-first then by date. */
  getMeta: async (
    locale: string,
    limit: number
  ): Promise<PROJECTS_META_QUERY_RESULT> => {
    const { data } = await cachedSanity({
      operation: "sanity.projects.meta",
      query: PROJECTS_META_QUERY,
      params: { locale, limit },
    });
    return data;
  },

  getPost: async (
    slug: string,
    locale: string,
    options?: FetchOptions
  ): Promise<PROJECT_QUERY_RESULT | null> => {
    const { data } = await cachedSanity({
      ...options,
      operation: "sanity.project",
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
