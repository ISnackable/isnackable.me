import type { Locale } from "@repo/internationalization/locales";

import { RESUME_LANGUAGES_QUERY, RESUME_QUERY } from "../queries/resume";
import type { RESUME_QUERY_RESULT } from "../sanity.types";
import { sanityFetch } from "../server/fetch";

export type ResumeData = NonNullable<RESUME_QUERY_RESULT>;

export function getResumeLanguages() {
  return sanityFetch(RESUME_LANGUAGES_QUERY, {
    operation: "sanity.resume.languages",
    perspective: "published",
  }).catch(() => []);
}

export function getResume(locale: Locale, perspective?: "published") {
  return sanityFetch(RESUME_QUERY, {
    operation: "sanity.resume",
    params: { locale },
    perspective,
  });
}
