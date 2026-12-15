import { defineQuery } from "groq";

export const RESUME_LANGUAGES_QUERY = defineQuery(`
  *[_type == "resume" && defined(firstName) && firstName != "" && defined(lastName) && lastName != ""]{language}
`);

export const RESUME_QUERY = defineQuery(`
  *[_type == "resume" && language == $locale][0]{
    _id,
    firstName,
    lastName,
    displayName,
    headerQuote,
    "pdf": pdf.asset->{url, mimeType},
    contact{email, phone, location, homepage, github, linkedin},
    sectionOrder,
    "showProfilePhoto": coalesce(layout.showProfilePhoto, true),
    profilePhoto{alt, crop, hotspot, asset->{_id, url}},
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
