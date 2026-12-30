import { defineQuery } from "groq";
import { articleTextProjection } from "../modules/query";
import { contentFragment } from "./content";
import {
  entrySeoFragment,
  imageFragment,
  translationFragment,
} from "./fragments";
import { entryLayoutFragment } from "./navigation";

const publicPostFilter = `_type == "post" && language == $locale && defined(slug.current) && seo.noIndex != true`;

const discoveredPostFilter = `${publicPostFilter}
  && ($topic == "" || $topic in tags)
  && (count($search) == 0 || [title, description, array::join(tags, " "), ${articleTextProjection}] match $search)`;

const postCardProjection = `
  _id, "slug": slug.current, title, description, date,
  image { ${imageFragment} },
  tags,
  "readingText": ${articleTextProjection}
`;

export const BLOG_INDEX_QUERY = defineQuery(`{
  "total": count(*[${discoveredPostFilter}]),
  "tags": array::unique(*[${publicPostFilter}].tags[]) | order(@ asc),
  "posts": *[${discoveredPostFilter}] | order(date desc, _id asc)[$start...$end]{
    ${postCardProjection}
  }
}`);

export const postBySlug = `*[_type == "post" && language == $locale && slug.current == $slug][0]`;

export const POST_QUERY = defineQuery(`
  ${postBySlug}{
    _id,
    _type,
    _updatedAt,
    title,
    "slug": slug.current,
    description,
    date,
    image {
      ${imageFragment}
    },
    authors[]->{name},
    tags,
    "commentsEnabled": commentsEnabled != false,
    ${contentFragment},
    ${translationFragment},
    ${entrySeoFragment},
    ${entryLayoutFragment}
  }
`);

export const LATEST_POSTS_QUERY = defineQuery(`
  *[${publicPostFilter}] | order(date desc, _id asc)[0...$limit]{
    ${postCardProjection}
  }
`);

/** Treat query text as prefix-search words; never allow user wildcard patterns. */
export function blogSearchTerms(q: string): string[] {
  return q.match(/[\p{L}\p{N}_-]+/gu)?.map((word) => `${word}*`) ?? [];
}
