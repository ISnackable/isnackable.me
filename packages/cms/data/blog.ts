import { defaultLocale, type Locale } from "@repo/internationalization/locales";
import {
  BLOG_INDEX_QUERY,
  blogSearchTerms,
  LATEST_POSTS_QUERY,
  POST_QUERY,
} from "../queries/blog";
import type { BLOG_INDEX_QUERY_RESULT } from "../sanity.types";
import { sanityFetch } from "../server/fetch";

export type PostMeta = BLOG_INDEX_QUERY_RESULT["posts"][number];

export const postsPerPage = 6;

export interface BlogFilters {
  page: number;
  q: string;
  tag: string;
}

export function getBlogIndex(locale: Locale, filters: BlogFilters) {
  const start = (filters.page - 1) * postsPerPage;
  return sanityFetch(BLOG_INDEX_QUERY, {
    operation: "sanity.blog.index",
    params: {
      locale,
      topic: filters.tag,
      search: blogSearchTerms(filters.q),
      start,
      end: start + postsPerPage,
    },
  });
}

export function getPost(
  slug: string,
  locale: Locale,
  perspective?: "published"
) {
  return sanityFetch(POST_QUERY, {
    operation: "sanity.post",
    params: { slug, locale, defaultLocale },
    perspective,
  });
}

export function getLatestPosts(locale: Locale, limit: number) {
  return sanityFetch(LATEST_POSTS_QUERY, {
    operation: "sanity.latest.posts",
    params: { locale, limit },
  });
}
