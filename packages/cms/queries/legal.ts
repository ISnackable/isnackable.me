import { defineQuery } from "groq";

import { contentFragment } from "./content";
import { seoFragment, translationFragment } from "./fragments";
import { entryLayoutFragment } from "./navigation";

export const legalBySlug = `*[_type == "legalPage" && language == $locale && slug.current == $slug][0]`;

export const LEGAL_PAGE_QUERY = defineQuery(`
  ${legalBySlug}{
    _id,
    _type,
    title,
    "slug": slug.current,
    description,
    ${contentFragment},
    ${translationFragment},
    ${seoFragment},
    ${entryLayoutFragment}
  }
`);
