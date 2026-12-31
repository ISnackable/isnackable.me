export const routes = {
  home: "",
  blog: "/blog",
  projects: "/projects",
  legal: "/legal",
  resume: "/resume",
  files: "/files",
} as const;

export const filesCardPrefix = "/files-static";
export const openGraphImageSuffix = "/opengraph-image";
export const previewPrefix = "/preview";
export const studioPrefix = "/studio";

export function localizedPath(locale: string, path: string) {
  return `/${locale}${path === "/" ? routes.home : path}`;
}

const contentCollections = ["blog", "projects", "legal"] as const;
export type ContentCollection = (typeof contentCollections)[number];

export function collectionForSegment(segment: string) {
  return contentCollections.find((name) => routes[name] === `/${segment}`);
}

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
    (collection === "legal" || `/${slug}` !== openGraphImageSuffix)
  );
}

/** A CMS slug is one raw segment, including any literal %, / or Unicode. */
export function contentPath(
  locale: string,
  collection: ContentCollection,
  slug: string
) {
  return `${localizedPath(locale, routes[collection])}/${encodeURIComponent(slug)}`;
}
