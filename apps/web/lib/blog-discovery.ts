import type { BlogFilters } from "@repo/cms/data/blog";

const pagePattern = /^\d{1,5}$/;

/** Bound the query size and offset before requesting results from Sanity. */
export function parseBlogFilters(params: URLSearchParams): BlogFilters {
  const rawPage = params.get("page") ?? "";
  const page = pagePattern.test(rawPage) ? Number(rawPage) : 1;
  return {
    page: Math.max(1, Math.min(page, 10_000)),
    q: (params.get("q") ?? "").trim().replace(/\s+/g, " ").slice(0, 100),
    tag: (params.get("tag") ?? "").trim().slice(0, 100),
  };
}

export function blogHref(locale: string, filters: BlogFilters) {
  const params = new URLSearchParams();
  if (filters.q) {
    params.set("q", filters.q);
  }
  if (filters.tag) {
    params.set("tag", filters.tag);
  }
  if (filters.page > 1) {
    params.set("page", String(filters.page));
  }
  const query = params.toString();
  return `/${locale}/blog${query ? `?${query}` : ""}`;
}
