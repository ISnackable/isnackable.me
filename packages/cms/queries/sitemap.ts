import { defineQuery } from "groq";
import { resumeFilter } from "./resume";

export const SITEMAP_QUERY = defineQuery(`
  {
    "pages": *[_type == "page"] | order(_createdAt asc, _id asc){
      route,
      language,
      _updatedAt,
      "noIndex": seo.noIndex == true
    },
    "resumes": *[${resumeFilter}] | order(_createdAt asc, _id asc){
      language, _updatedAt
    },
    "posts": *[_type == "post" && defined(slug.current) && seo.noIndex != true]{
      "slug": slug.current,
      language,
      _updatedAt
    },
    "projects": *[_type == "project" && defined(slug.current) && seo.noIndex != true]{
      "slug": slug.current,
      language,
      _updatedAt
    },
    "legalPages": *[_type == "legalPage" && defined(slug.current) && seo.noIndex != true]{
      "slug": slug.current,
      language,
      _updatedAt
    }
  }
`);
