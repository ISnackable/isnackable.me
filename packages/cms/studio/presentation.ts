import {
  type ContentCollection,
  contentPath,
  isContentSlug,
  previewPrefix,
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

function detailLocations(collection: ContentCollection) {
  return defineLocations({
    select: { title: "title", slug: "slug.current", language: "language" },
    resolve: (doc) => {
      if (!(isLocale(doc?.language) && isContentSlug(collection, doc?.slug))) {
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
          href: `${previewPrefix}/${doc.language}/${collection}`,
        });
      }
      return { locations };
    },
  });
}

// Studio is embedded on the same origin as the preview iframe.
export const previewUrl = {
  initial: `${previewPrefix}/${defaultLocale}`,
  previewMode: { enable: `${previewPrefix}/enable` },
};

export const resolve: PresentationPluginOptions["resolve"] = {
  locations: {
    settings: defineLocations({
      message: "Used across the site",
      locations: locales.map((locale) => ({
        title: `Home (${locale})`,
        href: `${previewPrefix}/${locale}`,
      })),
    }),
    page: defineLocations({
      select: { route: "route", language: "language", title: "title" },
      resolve: (doc) => {
        const route = pageRoutes.find((value) => value === doc?.route);
        if (!(route && isLocale(doc?.language))) {
          return { locations: [] };
        }
        return {
          locations: [
            {
              title: doc.title || pageLabels[route],
              href: `${previewPrefix}/${doc.language}${route === "home" ? "" : `/${route}`}`,
            },
          ],
        };
      },
    }),
    post: detailLocations("blog"),
    legalPage: detailLocations("legal"),
    project: detailLocations("projects"),
    resume: defineLocations({
      select: { title: "title", language: "language" },
      resolve: (doc) => ({
        locations: isLocale(doc?.language)
          ? [
              {
                title: doc.title || "Resume",
                href: `${previewPrefix}/${doc.language}/resume`,
              },
            ]
          : [],
      }),
    }),
  },
  mainDocuments: defineDocuments([
    ...pageRoutes.map((route) => ({
      route: `${previewPrefix}/:locale${route === "home" ? "" : `/${route}`}`,
      filter: `${pageIdentityFilter} && route == "${route}" && language == $locale`,
    })),
    {
      route: `${previewPrefix}/:locale/resume`,
      filter: '_type == "resume" && language == $locale',
    },
    {
      route: `${previewPrefix}/:locale/blog/:slug`,
      filter: '_type == "post" && language == $locale && slug.current == $slug',
    },
    {
      route: `${previewPrefix}/:locale/projects/:slug`,
      filter:
        '_type == "project" && language == $locale && slug.current == $slug',
    },
    {
      route: `${previewPrefix}/:locale/legal/:slug`,
      filter:
        '_type == "legalPage" && language == $locale && slug.current == $slug',
    },
  ]),
};
