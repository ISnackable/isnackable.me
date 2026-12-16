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
    const start = (filters.page - 1) * postsPerPage;
    const { data } = await cachedSanity({
      operation: "sanity.blog.index",
      query: BLOG_INDEX_QUERY,
      params: {
        locale,
        topic: filters.tag,
        search: blogSearchTerms(filters.q),
        start,
        end: start + postsPerPage,
      },
    });
    return { ...data, tags: stegaClean(data.tags) };
  },
  getPost: async (
    slug: string,
    locale: string,
    options?: FetchOptions
  ): Promise<POST_QUERY_RESULT | null> => {
    const { data } = await cachedSanity({
      ...options,
      operation: "sanity.post",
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
    const { data } = await cachedSanity({
      operation: "sanity.latest.posts",
      query: LATEST_POSTS_QUERY,
      params: { locale, limit },
    });
    return data;
  },
};
