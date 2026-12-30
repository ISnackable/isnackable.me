import { defineQuery } from "groq";
import { contentFragment } from "./content";
import {
  entrySeoFragment,
  imageFragment,
  translationFragment,
} from "./fragments";
import { entryLayoutFragment } from "./navigation";

const listedProjects = `*[_type == "project" && language == $locale && defined(slug.current) && seo.noIndex != true]`;
const sortedProjects = `${listedProjects} | order(coalesce(featured, false) desc, date desc, _id asc)`;
const projectCard = `
    _id,
    "slug": slug.current,
    title,
    summary,
    role,
    organization,
    technologies,
    date,
    "featured": coalesce(featured, false),
    coverImage {
      ${imageFragment}
    }
`;

export const PROJECTS_META_QUERY = defineQuery(`
  ${sortedProjects}[0...$limit]{ ${projectCard} }
`);

export const PROJECTS_INDEX_QUERY = defineQuery(`{
  "total": count(${listedProjects}),
  "items": ${sortedProjects}[$start...$end]{ ${projectCard} }
}`);

export const projectBySlug = `*[_type == "project" && language == $locale && slug.current == $slug][0]`;

export const PROJECT_QUERY = defineQuery(`
  ${projectBySlug}{
    _id,
    _type,
    _updatedAt,
    title,
    "slug": slug.current,
    summary,
    role,
    organization,
    technologies,
    status,
    startDate,
    endDate,
    repositoryUrl,
    liveUrl,
    date,
    coverImage {
      ${imageFragment}
    },
    ${contentFragment},
    ${translationFragment},
    ${entrySeoFragment},
    ${entryLayoutFragment},
    "related": ${sortedProjects}[_id != ^._id][0...2]{ ${projectCard} }
  }
`);
