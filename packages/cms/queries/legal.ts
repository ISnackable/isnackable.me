import { defineQuery } from "groq";
import { contentFragment } from "./content";
import { seoFragment, translationFragment } from "./fragments";

export const legalLocaleFilter = `_type == "legalPage" && coalesce(language, $defaultLocale) == $locale`;

export const LEGAL_PAGE_QUERY = defineQuery(`
  *[${legalLocaleFilter} && slug.current == $slug] | order(_createdAt asc, _id asc)[0]{
    _id,
    _type,
    title,
    "slug": slug.current,
    description,
    ${contentFragment},
    ${translationFragment},
    ${seoFragment}
  }
`);
