import { CodeIcon } from "@sanity/icons/Code";
import { DocumentTextIcon } from "@sanity/icons/DocumentText";
import { defineField } from "sanity";

import { defineModule } from "../../modules/define-module";
import { sectionEditorOptions } from "../shared/editorial";

const introductionFields = [
  defineField({
    name: "title",
    title: "Section heading",
    type: "string",
    validation: (rule) => rule.max(120),
  }),
  defineField({
    name: "description",
    type: "text",
    rows: 2,
    validation: (rule) => rule.max(350),
  }),
  defineField({
    name: "limit",
    title: "Number of items",
    type: "number",
    description: "Uses published items in the page language.",
    initialValue: 3,
    validation: (rule) => rule.integer().min(1).max(12),
  }),
];

export const projectsSection = defineModule({
  name: "projectsSection",
  title: "Projects",
  type: "object",
  icon: CodeIcon,
  options: sectionEditorOptions,
  fields: introductionFields,
  preview: {
    select: { subtitle: "title" },
    prepare({ subtitle }: { subtitle?: string }) {
      return {
        title: "Projects",
        subtitle: subtitle || "Recent work from the project collection",
      };
    },
  },
});

export const writingSection = defineModule({
  name: "writingSection",
  title: "Writing",
  type: "object",
  icon: DocumentTextIcon,
  options: sectionEditorOptions,
  fields: introductionFields,
  preview: {
    select: { subtitle: "title" },
    prepare({ subtitle }: { subtitle?: string }) {
      return {
        title: "Writing",
        subtitle: subtitle || "Recent posts from the blog collection",
      };
    },
  },
});
