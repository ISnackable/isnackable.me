import { BookIcon } from "@sanity/icons/Book";
import { CodeIcon } from "@sanity/icons/Code";
import { DocumentTextIcon } from "@sanity/icons/DocumentText";
import { UserIcon } from "@sanity/icons/User";
import { defineArrayMember, defineField } from "sanity";
import { collectionEditorOptions } from "../shared/editorial";

const descriptionFields = [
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
  ...descriptionFields,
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
  ...descriptionFields,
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

const entryPreview = {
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

const certificatePreview = {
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

export const resumeEntryFields = [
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
        preview: entryPreview,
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
        preview: entryPreview,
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
        preview: entryPreview,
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
        preview: certificatePreview,
      }),
    ],
  }),
];
