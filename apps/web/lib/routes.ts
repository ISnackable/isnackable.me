const resumePath = "/resume";

export const routes = {
  blog: "/blog",
  projects: "/projects",
  resume: resumePath,
  resumePdf: `${resumePath}/pdf`,
} as const;

export function localizedPath(locale: string, path: string) {
  return `/${locale}${path}`;
}

// Astro normalizes params with decodeURI, which leaves reserved characters
// escaped. Decode the original /:locale/:collection/:slug segment exactly once.
export function getContentSlug(request: Request) {
  const [, , slug] = new URL(request.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(slug);
}

export function resumePdfHref(
  locale: string,
  options: { preview: true } | { revision?: string | null }
) {
  const path = localizedPath(locale, routes.resumePdf);
  if ("preview" in options) {
    return `${path}?preview=1`;
  }
  if (options.revision) {
    return `${path}?${new URLSearchParams({ revision: options.revision })}`;
  }
  return path;
}
