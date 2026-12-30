import { defaultLocale, type Locale } from "@repo/internationalization/locales";
import {
  PROJECT_QUERY,
  PROJECTS_INDEX_QUERY,
  PROJECTS_META_QUERY,
} from "../queries/projects";
import type { PROJECTS_META_QUERY_RESULT } from "../sanity.types";
import { sanityFetch } from "../server/fetch";

export type ProjectMeta = PROJECTS_META_QUERY_RESULT[number];

export const projectsPerPage = 12;

export function getProjectsIndex(locale: Locale, page: number) {
  const start = (page - 1) * projectsPerPage;
  return sanityFetch(PROJECTS_INDEX_QUERY, {
    operation: "sanity.projects.index",
    params: { locale, start, end: start + projectsPerPage },
  });
}

export function getFeaturedProjects(locale: Locale, limit: number) {
  return sanityFetch(PROJECTS_META_QUERY, {
    operation: "sanity.projects.meta",
    params: { locale, limit },
  });
}

export function getProject(
  slug: string,
  locale: Locale,
  perspective?: "published"
) {
  return sanityFetch(PROJECT_QUERY, {
    operation: "sanity.project",
    params: { slug, locale, defaultLocale },
    perspective,
  });
}
