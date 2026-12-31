import type { BlogFilters } from "@repo/cms/data/blog";
import { localizedPath, routes } from "@repo/config/routes";

const pagePattern = /^\d{1,5}$/;

export type CollectionRoute =
  ({ kind: "blog" } & Partial<BlogFilters>) | { kind: "projects"; page?: number };

/** Bound offsets before passing them to Sanity. */
export function parsePage(params: URLSearchParams) {
  const rawPage = params.get("page") ?? "";
  const page = pagePattern.test(rawPage) ? Number(rawPage) : 1;

  return Math.max(1, Math.min(page, 10_000));
}

export function collectionHref(locale: string, route: CollectionRoute) {
  const params = new URLSearchParams();

  if (route.kind === "blog") {
    if (route.q) {
      params.set("q", route.q);
    }

    if (route.tag) {
      params.set("tag", route.tag);
    }
  }

  if (route.page && route.page > 1) {
    params.set("page", String(route.page));
  }

  const path = localizedPath(locale, routes[route.kind]);

  return params.size ? `${path}?${params}` : path;
}
