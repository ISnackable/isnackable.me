import { BookIcon } from "@sanity/icons/Book";
import { CodeIcon } from "@sanity/icons/Code";
import { ControlsIcon } from "@sanity/icons/Controls";
import { DocumentPdfIcon } from "@sanity/icons/DocumentPdf";
import { DocumentTextIcon } from "@sanity/icons/DocumentText";
import { TagIcon } from "@sanity/icons/Tag";
import { UserIcon } from "@sanity/icons/User";
import { defineArrayMember, defineField, defineType } from "sanity";
import { defaultLocaleId, i18nLocales } from "../../studio/localization";
import {
  collectionEditorOptions,
  hiddenAllFieldsGroup,
} from "../shared/editorial";
import { validateLocalizedIdentity } from "../utils/identity";

/**
 * Resume content type. Uses document-level internationalization — one resume
 * document per locale, linked via `translation.metadata` by the
 * `@sanity/document-internationalization` plugin.
 */
const sectionOptions = [
  { title: "Education", value: "education" },
  { title: "Professional experience", value: "professional" },
  { title: "Projects", value: "projects" },
  { title: "Certificates", value: "certificates" },
  { title: "Skills", value: "skills" },
];

const entryFields = [
  defineField({
    name: "title",
    title: "Title",
    type: "string",
    validation: (rule) => rule.required(),
  }),
  defineField({ name: "society", title: "Organization", type: "string" }),
  defineField({
    name: "date",
    title: "Date or date range",
    type: "string",
    description: "For example, 2024–Present or Sep 2021–Jun 2024.",
  }),
  defineField({
    name: "description",
    title: "Description bullets",
    type: "array",
    description: "One bullet per entry. Omit Markdown markers.",
    options: { collapseItemsAfter: 3 },
    of: [defineArrayMember({ type: "text", rows: 2 })],
  }),
  defineField({
    name: "tags",
    title: "Tags",
    type: "array",
    options: { layout: "tags" },
    of: [defineArrayMember({ type: "string" })],
  }),
];

const roleFields = [
  defineField({
    name: "title",
    title: "Role title",
    type: "string",
    validation: (rule) => rule.required(),
  }),
  defineField({
    name: "date",
    title: "Date or date range",
    type: "string",
  }),
  defineField({
    name: "description",
    title: "Description bullets",
    type: "array",
    options: { collapseItemsAfter: 3 },
    description: "One bullet per entry. Omit Markdown markers.",
    of: [defineArrayMember({ type: "text", rows: 2 })],
  }),
  defineField({
    name: "tags",
    title: "Tags",
    type: "array",
    options: { layout: "tags" },
    of: [defineArrayMember({ type: "string" })],
  }),
];

const experienceFields = [
  ...entryFields,
  defineField({
    name: "roles",
    title: "Grouped roles",
    description: "Use for multiple positions at one employer.",
    type: "array",
    options: collectionEditorOptions,
    of: [
      defineArrayMember({
        type: "object",
        icon: UserIcon,
        options: { collapsible: false },
        fields: roleFields,
        preview: {
          select: { title: "title", date: "date" },
          prepare({ title, date }: { title?: string; date?: string }) {
            return { title, subtitle: date };
          },
        },
      }),
    ],
  }),
];

const credentialFields = [
  defineField({
    name: "title",
    title: "Title",
    type: "string",
    validation: (rule) => rule.required(),
  }),
  defineField({
    name: "date",
    title: "Date or date range",
    type: "string",
  }),
  defineField({ name: "location", title: "Location", type: "string" }),
];

const entryPreviewConfig = {
  select: { title: "title", society: "society", date: "date" },
  prepare({
    title,
    society,
    date,
  }: {
    title?: string;
    society?: string;
    date?: string;
  }) {
    return {
      title,
      subtitle: [society, date].filter(Boolean).join(" · "),
    };
  },
};

const honorPreviewConfig = {
  select: {
    title: "title",
    issuer: "issuer",
    date: "date",
  },
  prepare({
    title,
    issuer,
    date,
  }: {
    title?: string;
    issuer?: string;
    date?: string;
  }) {
    return {
      title,
      subtitle: [issuer, date].filter(Boolean).join(" · "),
    };
  },
};

export const resume = defineType({
  name: "resume",
  title: "Resume",
  type: "document",
  icon: DocumentPdfIcon,
  validation: (rule) =>
    rule.custom((_value, context) => validateLocalizedIdentity(context)),
  groups: [
    { name: "profile", title: "Profile", icon: UserIcon, default: true },
    { name: "content", title: "Experience & projects", icon: CodeIcon },
    { name: "education", title: "Education & credentials", icon: BookIcon },
    { name: "skills", title: "Skills", icon: TagIcon },
    { name: "layout", title: "Layout", icon: ControlsIcon },
    hiddenAllFieldsGroup,
  ],
  fields: [
    defineField({
      name: "language",
      title: "Language",
      type: "string",
      group: "profile",
      readOnly: true,
      hidden: true,
      initialValue: defaultLocaleId,
      options: {
        list: i18nLocales.map((l) => ({ title: l.title, value: l.id })),
      },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "firstName",
      title: "First name",
      type: "string",
      group: "profile",
      description: "Used with last name in page metadata.",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "lastName",
      title: "Last name",
      type: "string",
      group: "profile",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "displayName",
      title: "Display name",
      type: "string",
      description:
        "Shown on the page. Leave empty to show a localized placeholder.",
      group: "profile",
    }),
    defineField({
      name: "headerQuote",
      title: "Header quote",
      type: "text",
      rows: 2,
      group: "profile",
    }),
    defineField({
      name: "profilePhoto",
      title: "Profile photo",
      type: "image",
      group: "profile",
      options: { hotspot: true },
      fields: [
        defineField({ name: "alt", title: "Alternative text", type: "string" }),
      ],
    }),
    defineField({
      name: "pdf",
      title: "Downloadable PDF",
      type: "file",
      group: "profile",
      description:
        "Upload a public PDF for this language. Leave empty to hide the download link.",
      options: {
        accept: "application/pdf",
        documentInternationalization: { exclude: true },
      },
      validation: (rule) =>
        rule.custom(
          (file) =>
            !file?.asset?._ref ||
            file.asset._ref.endsWith("-pdf") ||
            "Choose a PDF file."
        ),
    }),
    defineField({
      name: "contact",
      title: "Contact",
      type: "object",
      group: "profile",
      icon: UserIcon,
      description: "Public on the page.",
      options: { collapsible: false },
      fields: [
        defineField({ name: "email", title: "Email", type: "email" }),
        defineField({
          name: "phone",
          title: "Phone",
          type: "string",
          description:
            "Keep the country prefix and formatting you want readers to see.",
        }),
        defineField({ name: "location", title: "Location", type: "string" }),
        defineField({
          name: "homepage",
          title: "Website",
          type: "url",
          description: "Include https:// or http://.",
          validation: (rule) =>
            rule
              .uri({ scheme: ["https", "http"] })
              .warning(
                "Use a full website URL beginning with https:// or http://."
              ),
        }),
        defineField({
          name: "github",
          title: "GitHub username",
          type: "string",
          description: "Username only, without @ or https://github.com/.",
        }),
        defineField({
          name: "linkedin",
          title: "LinkedIn username",
          type: "string",
          description:
            "The identifier after /in/ in your LinkedIn profile URL.",
        }),
      ],
    }),
    defineField({
      name: "sectionOrder",
      title: "Section order",
      type: "array",
      group: "layout",
      description: "Empty sections are hidden.",
      initialValue: [
        "education",
        "professional",
        "projects",
        "certificates",
        "skills",
      ],
      of: [
        defineArrayMember({
          type: "string",
          options: { list: sectionOptions },
        }),
      ],
      validation: (rule) => rule.unique(),
    }),
    defineField({
      name: "experiences",
      title: "Professional experience",
      type: "array",
      group: "content",
      options: collectionEditorOptions,
      of: [
        defineArrayMember({
          type: "object",
          icon: UserIcon,
          options: { collapsible: false },
          fields: experienceFields,
          preview: entryPreviewConfig,
        }),
      ],
    }),
    defineField({
      name: "projects",
      title: "Projects",
      type: "array",
      group: "content",
      description: "Separate from the website Projects collection.",
      options: collectionEditorOptions,
      of: [
        defineArrayMember({
          type: "object",
          icon: CodeIcon,
          options: { collapsible: false },
          fields: [
            ...entryFields,
            defineField({ name: "url", title: "URL", type: "url" }),
          ],
          preview: entryPreviewConfig,
        }),
      ],
    }),
    defineField({
      name: "education",
      title: "Education",
      type: "array",
      group: "education",
      options: collectionEditorOptions,
      of: [
        defineArrayMember({
          type: "object",
          icon: BookIcon,
          options: { collapsible: false },
          fields: [
            ...credentialFields,
            defineField({
              name: "society",
              title: "Organization",
              type: "string",
            }),
          ],
          preview: entryPreviewConfig,
        }),
      ],
    }),
    defineField({
      name: "certificates",
      title: "Certificates",
      type: "array",
      group: "education",
      options: collectionEditorOptions,
      of: [
        defineArrayMember({
          type: "object",
          icon: DocumentTextIcon,
          options: { collapsible: false },
          fields: [
            ...credentialFields,
            defineField({ name: "issuer", title: "Issuer", type: "string" }),
          ],
          preview: honorPreviewConfig,
        }),
      ],
    }),
    defineField({
      name: "skills",
      title: "Skills",
      type: "array",
      group: "skills",
      options: collectionEditorOptions,
      of: [
        defineArrayMember({
          type: "object",
          icon: TagIcon,
          options: { collapsible: false },
          fields: [
            defineField({
              name: "type",
              title: "Skill category",
              type: "string",
              validation: (rule) => rule.required(),
            }),
            defineField({
              name: "items",
              title: "Skills in this category",
              type: "array",
              options: { layout: "tags" },
              of: [defineArrayMember({ type: "string" })],
            }),
          ],
          preview: {
            select: { title: "type", items: "items" },
            prepare({ title, items }: { title?: string; items?: string[] }) {
              return {
                title,
                subtitle: Array.isArray(items) ? items.join(", ") : undefined,
              };
            },
          },
        }),
      ],
    }),
    defineField({
      name: "layout",
      title: "Profile photo",
      type: "object",
      group: "layout",
      options: { collapsible: false },
      fields: [
        defineField({
          name: "showProfilePhoto",
          title: "Show profile photo",
          type: "boolean",
          initialValue: true,
        }),
      ],
    }),
  ],
  preview: {
    select: {
      displayName: "displayName",
      language: "language",
      media: "profilePhoto",
    },
    prepare({ displayName, language, media }) {
      return {
        title: displayName || "Your name",
        subtitle: language ? language.toUpperCase() : "Resume",
        media,
      };
    },
  },
});
