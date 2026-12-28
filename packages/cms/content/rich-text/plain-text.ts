import type { TypedObject } from "@portabletext/types";
import { isVisualModule, type VisualModule } from "../../modules/types";
import type { RichTextNode } from "./types";

function moduleText(node: VisualModule) {
  switch (node._type) {
    case "calloutModule":
      return `${node.title ?? ""} ${toPlainText(node.body)}`;
    case "quoteModule":
      return [node.quote, node.attribution, node.sourceLabel]
        .filter(Boolean)
        .join(" ");
    case "galleryModule": {
      const captions = node.images
        ?.map((image) => image.caption ?? "")
        .join(" ");
      return `${node.title ?? ""} ${captions ?? ""}`;
    }
    case "accordionModule": {
      const items = node.items
        ?.map((item) => `${item.title ?? ""} ${toPlainText(item.body)}`)
        .join(" ");
      return `${node.title ?? ""} ${items ?? ""}`;
    }
    default:
      return "";
  }
}

/** Inline objects without span text do not contribute to headings or reading time. */
export function blockText(block: RichTextNode) {
  return block.children?.map((span) => span.text ?? "").join("") ?? "";
}

function plainText(block: RichTextNode): string {
  if (block.attributes?.hidden) {
    return "";
  }
  if (isVisualModule(block)) {
    return moduleText(block);
  }
  if (block._type === "image" && block.asset) {
    return block.caption ?? "";
  }
  return block._type === "block" ? blockText(block) : "";
}

/** Reader-visible text, including module content and excluding presentation fields. */
export function toPlainText(body?: readonly TypedObject[] | null): string {
  return body?.map(plainText).join("\n") ?? "";
}
