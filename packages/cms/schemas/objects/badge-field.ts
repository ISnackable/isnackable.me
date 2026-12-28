import { CreditCardIcon } from "@sanity/icons/CreditCard";
import { DocumentTextIcon } from "@sanity/icons/DocumentText";
import { UserIcon } from "@sanity/icons/User";
import { defineArrayMember, defineField } from "sanity";
import { hiddenAllFieldsGroup, imageAltField } from "../shared/editorial";

export const badgeField = defineField({
  name: "badge",
  title: "Lanyard badge",
  type: "object",
  group: "badge",
  icon: CreditCardIcon,
  options: { collapsible: false },
  description:
    "Separate from the main heading. Remove this object to hide the lanyard.",
  groups: [
    {
      name: "identity",
      title: "Name & portrait",
      icon: UserIcon,
      default: true,
    },
    { name: "front", title: "Front text", icon: CreditCardIcon },
    { name: "back", title: "Back text", icon: DocumentTextIcon },
    hiddenAllFieldsGroup,
  ],
  fields: [
    defineField({
      name: "displayName",
      title: "Badge name",
      type: "string",
      group: "identity",
      description: "Leave empty to show Badge name.",
      validation: (rule) => rule.max(80),
    }),
    defineField({
      name: "portrait",
      title: "Badge portrait",
      type: "image",
      group: "identity",
      options: { collapsible: false, hotspot: true },
      fields: [imageAltField],
    }),
    defineField({
      name: "status",
      type: "string",
      group: "front",
      validation: (rule) => rule.max(24),
    }),
    defineField({
      name: "pass",
      title: "Pass label",
      type: "string",
      group: "front",
      validation: (rule) => rule.max(40),
    }),
    defineField({
      name: "handle",
      type: "string",
      group: "front",
      description: "Display text only; does not link to a profile.",
      validation: (rule) => rule.max(40),
    }),
    defineField({
      name: "summary",
      type: "text",
      rows: 2,
      group: "front",
      description: "Two lines: beside the handle, then below it.",
      validation: (rule) => rule.max(100),
    }),
    defineField({
      name: "details",
      type: "array",
      group: "front",
      description: "Up to three lines on the badge front.",
      of: [defineArrayMember({ type: "string" })],
      validation: (rule) => rule.max(3),
    }),
    defineField({
      name: "backTitle",
      title: "Back heading",
      type: "string",
      group: "back",
      validation: (rule) => rule.max(40),
    }),
    defineField({
      name: "backSubtitle",
      title: "Back introduction",
      type: "text",
      group: "back",
      rows: 2,
      validation: (rule) => rule.max(100),
    }),
    defineField({
      name: "backDescription",
      title: "Back description",
      type: "text",
      group: "back",
      rows: 3,
      validation: (rule) => rule.max(250),
    }),
  ],
});
