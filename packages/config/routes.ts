export const routes = {
  blog: "/blog",
  projects: "/projects",
  resume: "/resume",
} as const;

export function localizedPath(locale: string, path: string) {
  return `/${locale}${path}`;
}

/** A CMS slug is one raw segment, including any literal %, / or Unicode. */
export function contentPath(
  locale: string,
  collection: "blog" | "projects" | "legal",
  slug: string
) {
  return `/${locale}/${collection}/${encodeURIComponent(slug)}`;
}
