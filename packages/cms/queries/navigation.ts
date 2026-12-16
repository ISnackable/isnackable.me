import { defineQuery } from "groq";

// Fetch both languages together. If a translation exists, show only that locale.
export const LEGAL_LINKS_QUERY = defineQuery(`
  *[_type == "legalPage" && defined(slug.current) &&
    coalesce(language, $defaultLocale) in [$locale, $defaultLocale]]
  | order(_createdAt asc, _id asc){
    "language": coalesce(language, $defaultLocale), "slug": slug.current, title
  }
`);
