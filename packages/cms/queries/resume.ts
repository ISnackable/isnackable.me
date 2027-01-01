import { defineQuery } from "groq";

import { imageFragment } from "./fragments";

/** Profile eligibility is shared by routes, alternates, social cards and the sitemap. */
export const resumeFilter = `_type == "resume" && defined(language) &&
    defined(firstName) && firstName != "" && defined(lastName) && lastName != ""`;

export const resumeByLocale = `*[${resumeFilter} && language == $locale] | order(_createdAt asc, _id asc)[0]`;

export const RESUME_LANGUAGES_QUERY = defineQuery(`
  *[${resumeFilter}]{language}
`);

export const RESUME_QUERY = defineQuery(`
  ${resumeByLocale}{
    _id,
    firstName,
    lastName,
    displayName,
    headerQuote,
    "pdf": pdf.asset->{url, mimeType},
    contact{email, phone, location, homepage, github, linkedin},
    sectionOrder,
    "showProfilePhoto": coalesce(layout.showProfilePhoto, true),
    profilePhoto { ${imageFragment} },
    experiences[]{
      title, society, date, description, tags,
      roles[]{title, date, description, tags}
    },
    projects[]{title, society, date, url, description, tags},
    education[]{title, date, location},
    certificates[]{title, issuer, date, location},
    skills[]{type, items}
  }
`);
