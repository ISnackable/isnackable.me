import { defineQuery } from "groq";
import { postBySlug } from "./blog";
import { entrySeoFragment } from "./fragments";
import { legalLocaleFilter } from "./legal";
import { pageByRoute, pageSeoText } from "./pages";
import { projectBySlug } from "./projects";
import { resumeFilter } from "./resume";

// Share document selection with HTML, but leave bodies, media and translations
// out of standalone image requests.
export const PAGE_CARD_QUERY = defineQuery(`
  ${pageByRoute}{ ${pageSeoText} }
`);

export const POST_CARD_QUERY = defineQuery(`
  ${postBySlug}{ title, ${entrySeoFragment} }
`);

export const PROJECT_CARD_QUERY = defineQuery(`
  ${projectBySlug}{ title, ${entrySeoFragment} }
`);

export const LEGAL_CARD_QUERY = defineQuery(`
  *[${legalLocaleFilter} && slug.current == $slug] | order(_createdAt asc, _id asc)[0]{
    title, ${entrySeoFragment}
  }
`);

export const RESUME_CARD_QUERY = defineQuery(`
  *[${resumeFilter} && language == $locale] | order(_createdAt asc, _id asc)[0]{
    firstName, lastName, headerQuote
  }
`);
