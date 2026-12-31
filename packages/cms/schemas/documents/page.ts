import { routes } from "@repo/config/routes";
import { BlockContentIcon } from "@sanity/icons/BlockContent";
import { CogIcon } from "@sanity/icons/Cog";
import { DocumentIcon } from "@sanity/icons/Document";
import { SearchIcon } from "@sanity/icons/Search";
import { defineArrayMember, defineField, defineType } from "sanity";
import { pageLabels, pageRoutes } from "../../content/pages";
import { validateModuleAnchors } from "../../modules/anchors";
import { articleModuleMembers } from "../../modules/schema";
import type { Page } from "../../sanity.types";
import { hiddenAllFieldsGroup, languageField } from "../shared/editorial";
import { validateLocalizedIdentity } from "../utils/identity";

const singletonSections = [
  "heroSection",
  "aboutSection",
  "projectsSection",
  "writingSection",
];

function validateSections(sections: Page["sections"] = []) {
  const seen = new Set<string>();
  for (const { _type } of sections) {
    if (!singletonSections.includes(_type)) {
      continue;
    }
    if (seen.has(_type)) {
      return "Hero, About, Projects and Writing can appear only once each.";
    }
    seen.add(_type);
  }
  return validateModuleAnchors(sections);
}

/** Pages share the document translation workflow used by posts and projects. */
export const page = defineType({
  name: "page",
  title: "Page",
  type: "document",
  icon: DocumentIcon,
  groups: [
    {
      name: "content",
      title: "Page content",
      icon: BlockContentIcon,
      default: true,
    },
    { name: "seo", title: "SEO", icon: SearchIcon },
    { name: "settings", title: "Page details", icon: CogIcon },
    hiddenAllFieldsGroup,
  ],
  fields: [
    defineField({
      name: "route",
      title: "Page address",
      type: "string",
      group: "settings",
      description:
        "Set when the page is created and shared by its translations.",
      readOnly: true,
      options: {
        list: pageRoutes.map((route) => ({
          title: `${pageLabels[route]} ( ${routes[route] || "/"} )`,
          value: route,
        })),
      },
      validation: (rule) => rule.required(),
    }),
    { ...languageField, group: "settings" },
    defineField({
      name: "title",
      title: "Page title",
      type: "string",
      group: "content",
      description: "Also used as the search title unless SEO overrides it.",
      hidden: ({ document }) => document?.route === "home",
      readOnly: ({ document }) => document?.route === "home",
      validation: (rule) =>
        rule.custom(
          (value, context) =>
            context.document?.route === "home" ||
            Boolean(value?.trim()) ||
            "Add a page title."
        ),
    }),
    defineField({
      name: "description",
      title: "Page description",
      type: "text",
      group: "content",
      rows: 3,
      description:
        "Also used as the search description unless SEO overrides it.",
      hidden: ({ document }) => document?.route === "home",
      readOnly: ({ document }) => document?.route === "home",
    }),
    defineField({
      name: "seo",
      title: "SEO",
      type: "seo",
      group: "seo",
    }),
    defineField({
      name: "sections",
      title: "Page builder",
      type: "array",
      group: "content",
      description:
        "Hero, About, Projects and Writing can appear once each. Other modules can repeat.",
      hidden: ({ document }) => document?.route !== "home",
      of: [
        ...singletonSections.map((type) => defineArrayMember({ type })),
        ...articleModuleMembers,
      ],
      options: {
        layout: "list",
        modal: { type: "dialog", width: 3 },
        insertMenu: {
          showIcons: true,
          views: [{ name: "list" }, { name: "grid" }],
          groups: [
            {
              name: "sections",
              title: "Page sections",
              of: singletonSections,
            },
            {
              name: "blocks",
              title: "Content blocks",
              of: articleModuleMembers.map(({ type }) => type),
            },
          ],
        },
      },
      validation: (rule) => rule.max(30).custom(validateSections),
    }),
  ],
  validation: (rule) =>
    rule.custom((_value, context) => validateLocalizedIdentity(context)),
  preview: {
    select: { title: "title", language: "language", route: "route" },
    prepare({
      title,
      language,
      route,
    }: Pick<Page, "title" | "language" | "route">) {
      return {
        title: route === "home" ? pageLabels.home : title || route,
        subtitle: `${language?.toUpperCase()} · /${route === "home" ? "" : route}`,
      };
    },
  },
});
