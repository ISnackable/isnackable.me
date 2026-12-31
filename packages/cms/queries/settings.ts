import { defineQuery } from "groq";

import { socialImageFragment } from "./fragments";

export const SETTINGS_QUERY = defineQuery(`
  *[_type == "settings" && _id == "settings"][0]{
    title, description, authorName, authorUrl, twitterHandle,
    githubUrl, linkedinUrl,
    ogImage { ${socialImageFragment} }
  }
`);
