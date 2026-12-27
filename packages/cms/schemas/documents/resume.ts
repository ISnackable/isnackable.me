import { BookIcon } from "@sanity/icons/Book";
import { CodeIcon } from "@sanity/icons/Code";
import { ControlsIcon } from "@sanity/icons/Controls";
import { DocumentPdfIcon } from "@sanity/icons/DocumentPdf";
import { TagIcon } from "@sanity/icons/Tag";
import { UserIcon } from "@sanity/icons/User";
import {
  defineArrayMember,
  defineField,
  defineType,
  type PreviewValue,
} from "sanity";
import { resumeEntryFields } from "../objects/resume-entries";
import {
  collectionEditorOptions,
  hiddenAllFieldsGroup,
  languageField,
} from "../shared/editorial";
import { validateLocalizedIdentity } from "../utils/identity";

const sectionOptions = [
  { title: "Education", value: "education" },
  { title: "Professional experience", value: "professional" },
  { title: "Projects", value: "projects" },
  { title: "Certificates", value: "certificates" },
  { title: "Skills", value: "skills" },
];

/** Each locale has its own résumé linked through Sanity translation metadata. */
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
    { ...languageField, group: "profile" },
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
    ...resumeEntryFields,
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
                subtitle: items?.join(", "),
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
    prepare({
      displayName,
      language,
      media,
    }: {
      displayName?: string;
      language?: string;
      media?: PreviewValue["media"];
    }) {
      return {
        title: displayName || "Your name",
        subtitle: language ? language.toUpperCase() : "Resume",
        media,
      };
    },
  },
});
