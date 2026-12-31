import { defineQuery } from "groq";

import { SETTINGS_QUERY } from "./settings";

// Fetch both languages together. If a translation exists, show only that locale.
export const LEGAL_LINKS_QUERY = defineQuery(`
  *[_type == "legalPage" && defined(slug.current) &&
    language in [$locale, $defaultLocale]]
  | order(_createdAt asc, _id asc){
    language, "slug": slug.current, title
  }
`);

// Project the layout inside the matched document so an unknown slug returns only null.
export const entryLayoutFragment = `
  "settings": ${SETTINGS_QUERY},
  "legalLinks": ${LEGAL_LINKS_QUERY}
` as const;
