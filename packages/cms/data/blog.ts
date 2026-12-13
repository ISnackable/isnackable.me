import { stegaClean } from "@sanity/client/stega";
import { cachedSanity, type FetchOptions } from "../live";
import { cleanArticleModules } from "../modules/presentation";

import {
  BLOG_INDEX_QUERY,
  blogSearchTerms,
  LATEST_POSTS_QUERY,
  POST_QUERY,
} from "../queries/blog";
import type {
  BLOG_INDEX_QUERY_RESULT,
  LATEST_POSTS_QUERY_RESULT,
  POST_QUERY_RESULT,
} from "../sanity.types";

import { enabled } from "./enabled";

export const postsPerPage = 6;

export interface BlogFilters {
  page: number;
  q: string;
  tag: string;
}

export const blog = {
  getIndex: async (
    locale: string,
    filters: BlogFilters
  ): Promise<BLOG_INDEX_QUERY_RESULT> => {
    const empty = { posts: [], tags: [], total: 0 };
    if (!enabled) {
      return empty;
    }
    try {
      const start = (filters.page - 1) * postsPerPage;
      const { data } = await cachedSanity({
        query: BLOG_INDEX_QUERY,
        params: {
          locale,
          topic: filters.tag,
          search: blogSearchTerms(filters.q),
          start,
          end: start + postsPerPage,
        },
      });
      return data ? { ...data, tags: stegaClean(data.tags) } : empty;
    } catch {
      return empty;
    }
  },
  getPost: async (
    slug: string,
    locale: string,
    options?: FetchOptions
  ): Promise<POST_QUERY_RESULT | null> => {
    if (!enabled) {
      return null;
    }

    const { data } = await cachedSanity({
      ...options,
      query: POST_QUERY,
      params: { slug, locale },
    });
    return data
      ? {
          ...data,
          content: cleanArticleModules(data.content),
          translations: stegaClean(data.translations),
        }
      : null;
  },

  /** Most recent posts for the homepage blog section. */
  getLatestPosts: async (
    locale: string,
    limit: number
  ): Promise<LATEST_POSTS_QUERY_RESULT> => {
    if (!enabled) {
      return [];
    }

    try {
      const { data } = await cachedSanity({
        query: LATEST_POSTS_QUERY,
        params: { locale, limit },
      });
      return data ?? [];
    } catch {
      return [];
    }
  },
};
