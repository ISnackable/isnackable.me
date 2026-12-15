import { contentPath } from "@repo/config/routes";
import { defaultLocale } from "@repo/internationalization/locales";
import { cachedSanity } from "../live";

import { SITEMAP_QUERY } from "../queries/sitemap";
import type { SitemapEntry } from "../types";

export const sitemap = {
  /**
   * Combines filesystem routes with CMS content and page visibility.
   * Unavailable datasets retain only the supplied static routes.
   */
  getPaths: async (
    locales: readonly string[],
    staticRoutes: readonly string[]
  ): Promise<SitemapEntry[]> => {
    const staticPaths = locales.flatMap((locale) =>
      staticRoutes.map((route) => ({
        href: `/${locale}${route ? `/${route}` : ""}`,
      }))
    );
    try {
      const { data: result } = await cachedSanity({
        query: SITEMAP_QUERY,
        perspective: "published",
        stega: false,
      });

      if (!result) {
        return staticPaths;
      }

      const pagePaths: SitemapEntry[] = staticPaths.flatMap((entry) => {
        // The query orders duplicates like PAGE_QUERY, so the first match is
        // the same canonical document used by the page's metadata.
        const page = result.pages.find(
          ({ route, language }) =>
            route &&
            language &&
            entry.href === `/${language}${route === "home" ? "" : `/${route}`}`
        );
        return page?.noIndex
          ? []
          : [{ ...entry, _updatedAt: page?._updatedAt }];
      });

      const postPaths: SitemapEntry[] = result.posts
        .filter((post) => post.language && locales.includes(post.language))
        .filter(
          (post): post is typeof post & { slug: string; language: string } =>
            Boolean(post.slug)
        )
        .map((post) => ({
          href: contentPath(post.language, "blog", post.slug),
          _updatedAt: post._updatedAt,
        }));

      const projectPaths: SitemapEntry[] = result.projects
        .filter(
          (project) => project.language && locales.includes(project.language)
        )
        .filter(
          (
            project
          ): project is typeof project & { slug: string; language: string } =>
            Boolean(project.slug)
        )
        .map((project) => ({
          href: contentPath(project.language, "projects", project.slug),
          _updatedAt: project._updatedAt,
        }));

      const legalPaths: SitemapEntry[] = result.legalPages.flatMap((page) => {
        const locale = page.language ?? defaultLocale;
        return page.slug && locales.includes(locale)
          ? [
              {
                href: contentPath(locale, "legal", page.slug),
                _updatedAt: page._updatedAt,
              },
            ]
          : [];
      });

      return [...pagePaths, ...postPaths, ...projectPaths, ...legalPaths];
    } catch {
      return staticPaths;
    }
  },
};
