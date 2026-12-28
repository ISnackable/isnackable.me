import { defaultLocale } from "@repo/internationalization/locales";
import { defineQuery } from "groq";
import {
  moduleAttributesProjection,
  visualModuleProjection,
} from "../modules/query";
import { imageFragment, socialImageFragment } from "./fragments";

// English pages use fixed singleton IDs. The translations plugin assigns its own IDs.
export const pageIdentityFilter = `_type == "page" && (language != "${defaultLocale}" || _id == "page-" + route + "-" + language)`;
export const pageByRoute = `*[${pageIdentityFilter} && route == $route && language == $locale][0]`;
export const pageSeoText = `
  "title": coalesce(seo.title, select(route != "home" => title), ""),
  "description": coalesce(seo.description, select(route != "home" => description), "")
`;

export const PAGE_QUERY = defineQuery(`
  ${pageByRoute}{
    _id, _type, route, language,
    "title": select(route != "home" => title),
    "description": select(route != "home" => description),
    "seo": {
      ${pageSeoText},
      "image": seo.image { ${socialImageFragment} },
      "noIndex": seo.noIndex == true
    },
    sections[attributes.hidden != true]{
      _key, _type, ${moduleAttributesProjection},
      ${visualModuleProjection},
      _type == "heroSection" => {
        displayName, tagline,
        nameGraphic { viewBox, paths },
        terminalUser, terminalInterests,
        featureImage { ${imageFragment} },
        sticker { ${imageFragment} },
        badge {
          displayName,
          portrait { ${imageFragment} },
          status, pass, handle, summary, details, backTitle, backSubtitle, backDescription
        },
        gallery[]{ _key, ${imageFragment}, caption },
        galleryCaption,
        folderLabel,
        "folderItems": folderItems[]{
          "_key": coalesce(_key, _ref),
          "document": @->{
            _type, language, title, "slug": slug.current,
            "summary": select(_type == "project" => summary, description)
          }
        }[document._type in ["project", "post"] && document.language == $locale && defined(document.slug)][0...3]{
          _key, document{ _type, title, slug, summary }
        },
        tracks[]{ _key, title, artist, url, cover { ${imageFragment} } }
      },
      _type == "aboutSection" => {
        headline, biography,
        interests[]{ _key, area, title, description,
          image { ${imageFragment}, caption }
        }
      },
      _type == "projectsSection" => { title, description, limit },
      _type == "writingSection" => { title, description, limit }
    }
  }
`);
