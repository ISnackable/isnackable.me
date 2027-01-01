import {
  ALL_FIELDS_GROUP,
  defineField,
  type ArrayOptions,
  type ObjectOptions,
  type PreviewValue,
} from "sanity";

import { defaultLocale } from "@repo/internationalization/locales";

import { i18nLocales } from "../../studio/localization";

/** Keep the initial form focused; Studio still reveals deep-linked fields. */
export const hiddenAllFieldsGroup = { ...ALL_FIELDS_GROUP, hidden: true };

/** Authors start in the source language. The translation plugin sets other languages. */
export const languageField = defineField({
  name: "language",
  title: "Language",
  type: "string",
  readOnly: true,
  hidden: true,
  initialValue: defaultLocale,
  options: { list: i18nLocales.map(({ id, title }) => ({ title, value: id })) },
  validation: (rule) => rule.required(),
});

export const sectionEditorOptions: ObjectOptions = {
  collapsible: false,
  modal: { type: "dialog", width: 3 },
};

/** Long collections stay compact, with the remaining entries one click away. */
export const collectionEditorOptions: ArrayOptions = {
  layout: "list",
  modal: { type: "dialog", width: 2 },
  collapseItemsAfter: 4,
};

export const imageAltField = defineField({
  name: "alt",
  title: "Alternative text",
  type: "string",
  description: "Describe what the image conveys for someone who cannot see it.",
  validation: (rule) => rule.required(),
});

export function prepareEntryPreview({
  title,
  subtitle,
  media,
  language,
}: {
  title?: string;
  subtitle?: string;
  media?: PreviewValue["media"];
  language?: string;
}) {
  return {
    title,
    subtitle: [language?.toUpperCase(), subtitle].filter(Boolean).join(" · "),
    media,
  };
}
