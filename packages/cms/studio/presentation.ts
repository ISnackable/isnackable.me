import {
  type ContentCollection,
  contentPath,
  isContentSlug,
  localizedPath,
  previewPrefix,
  routes,
} from "@repo/config/routes";
import {
  defaultLocale,
  isLocale,
  locales,
} from "@repo/internationalization/locales";
import {
  defineDocuments,
  defineLocations,
  type PresentationPluginOptions,
} from "sanity/presentation";
import { pageLabels, pageRoutes } from "../content/pages";
import { pageIdentityFilter } from "../queries/pages";
import type { Page, Resume } from "../sanity.types";

// Sanity resolves the selected paths, so slug.current arrives as a string.
interface EntryLocation {
  language?: string;
  slug?: string;
  title?: string;
}
type PageLocation = Pick<Page, "route" | "language" | "title">;
type ResumeLocation = Pick<Resume, "language" | "displayName">;

function detailLocations(collection: ContentCollection) {
  return defineLocations({
    select: { title: "title", slug: "slug.current", language: "language" },
    resolve: (doc: EntryLocation | null) => {
      if (!isLocale(doc?.language) || !isContentSlug(collection, doc.slug)) {
        return { locations: [] };
      }
      const locations = [
        {
          title: doc.title || "Untitled",
          href: previewPrefix + contentPath(doc.language, collection, doc.slug),
        },
      ];
      if (collection !== "legal") {
        locations.push({
          title: pageLabels[collection],
          href: previewPrefix + localizedPath(doc.language, routes[collection]),
        });
      }
      return { locations };
    },
  });
}

// Studio is embedded on the same origin as the preview iframe.
export const previewUrl = {
  initial: previewPrefix + localizedPath(defaultLocale, routes.home),
  previewMode: { enable: `${previewPrefix}/enable` },
};

export const resolve: PresentationPluginOptions["resolve"] = {
  locations: {
    settings: defineLocations({
      message: "Used across the site",
      locations: locales.map((locale) => ({
        title: `Home (${locale})`,
        href: previewPrefix + localizedPath(locale, routes.home),
      })),
    }),
    page: defineLocations({
      select: { route: "route", language: "language", title: "title" },
      resolve: (doc: PageLocation | null) => {
        const route = doc?.route;
        if (!isLocale(doc?.language) || !route || !pageRoutes.includes(route)) {
          return { locations: [] };
        }
        return {
          locations: [
            {
              title: doc.title || pageLabels[route],
              href: previewPrefix + localizedPath(doc.language, routes[route]),
            },
          ],
        };
      },
    }),
    post: detailLocations("blog"),
    legalPage: detailLocations("legal"),
    project: detailLocations("projects"),
    resume: defineLocations({
      select: { displayName: "displayName", language: "language" },
      resolve: (doc: ResumeLocation | null) => {
        if (!isLocale(doc?.language)) {
          return { locations: [] };
        }
        return {
          locations: [
            {
              title: doc.displayName || "Resume",
              href: previewPrefix + localizedPath(doc.language, routes.resume),
            },
          ],
        };
      },
    }),
  },
  mainDocuments: defineDocuments([
    ...pageRoutes.map((route) => ({
      route: `${previewPrefix}/:locale${routes[route]}`,
      filter: `${pageIdentityFilter} && route == "${route}" && language == $locale`,
    })),
    {
      route: `${previewPrefix}/:locale${routes.resume}`,
      filter: '_type == "resume" && language == $locale',
    },
    {
      route: `${previewPrefix}/:locale${routes.blog}/:slug`,
      filter: '_type == "post" && language == $locale && slug.current == $slug',
    },
    {
      route: `${previewPrefix}/:locale${routes.projects}/:slug`,
      filter:
        '_type == "project" && language == $locale && slug.current == $slug',
    },
    {
      route: `${previewPrefix}/:locale${routes.legal}/:slug`,
      filter:
        '_type == "legalPage" && language == $locale && slug.current == $slug',
    },
  ]),
};
