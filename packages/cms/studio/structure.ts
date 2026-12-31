import { DocumentIcon } from "@sanity/icons/Document";
import { defineSingleton } from "sanity";
import type { StructureBuilder } from "sanity/structure";

import { defaultLocale } from "@repo/internationalization/locales";

import { apiVersion } from "../api-version";
import { getPageInitialValue, pageLabels, pageRoutes } from "../content/pages";
import { localizedSchemaTypes } from "./localization";

/** Only source pages have fixed IDs. The translation plugin creates linked documents. */
export const pageSingletons = pageRoutes.map((route) =>
  defineSingleton({
    id: route,
    documentId: `page-${route}-${defaultLocale}`,
    schemaType: "page",
    title: pageLabels[route],
    initialValue: getPageInitialValue(route),
  }),
);

function collection(S: StructureBuilder, type: string, title: string) {
  return S.documentTypeListItem(type)
    .title(title)
    .child(
      S.documentTypeList(type)
        .title(title)
        .apiVersion(apiVersion)
        .filter("_type == $type && language == $language")
        .params({ type, language: defaultLocale }),
    );
}

const titles: Record<string, string> = {
  author: "Authors",
  "media.folder": "Media Folders",
  "media.tag": "Media Tags",
  post: "All posts",
  project: "All projects",
};

const nestedTypes = new Set(["resume", "legalPage", "translation.metadata"]);

export const structure = (S: StructureBuilder) =>
  S.list()
    .id("content")
    .title("Content")
    .items([
      S.listItem()
        .id("pages")
        .title("Pages")
        .icon(DocumentIcon)
        .child(
          S.list()
            .id("pages")
            .title("Pages")
            .items([
              ...pageRoutes.map((route) => S.listItem().singleton(route)),
              S.divider(),
              collection(S, "resume", "Résumés"),
              collection(S, "legalPage", "Legal pages"),
            ]),
        ),
      S.listItem().singleton("settings"),
      S.divider(),
      ...S.documentTypeListItems().flatMap((item) => {
        const type = item.getId();

        if (!type || nestedTypes.has(type)) {
          return [];
        }

        const title = titles[type] ?? item.getTitle() ?? type;

        return localizedSchemaTypes.some((name) => name === type)
          ? [collection(S, type, title)]
          : [item.title(title).showCount()];
      }),
    ]);
