import { siteConfig } from "./site";

export const routes = {
  home: "",
  blog: "/blog",
  projects: "/projects",
  resume: "/resume",
} as const;

export function localizedPath(locale: string, path: string) {
  return `/${locale}${path}`;
}

export function filesHref(locale: string) {
  return localizedPath(locale, siteConfig.files.path);
}

export type ContentCollection = "blog" | "projects" | "legal";

/** Reject segments that the URL parser or a static Astro route would intercept. */
export function isContentSlug(
  collection: ContentCollection,
  slug: unknown
): slug is string {
  return (
    typeof slug === "string" &&
    slug.length > 0 &&
    slug !== "." &&
    slug !== ".." &&
    (collection === "legal" || slug !== "opengraph-image")
  );
}

/** A CMS slug is one raw segment, including any literal %, / or Unicode. */
export function contentPath(
  locale: string,
  collection: ContentCollection,
  slug: string
) {
  return `/${locale}/${collection}/${encodeURIComponent(slug)}`;
}

export const previewPrefix = "/preview";
