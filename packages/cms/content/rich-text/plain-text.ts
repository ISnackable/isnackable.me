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
  if (block._type === "block") {
    return Array.isArray(block.children)
      ? block.children
          .map((span) => (typeof span?.text === "string" ? span.text : ""))
          .join("")
      : "";
  }
  return "";
}

/** Reader-visible text, including module content and excluding presentation fields. */
export function toPlainText(body?: readonly TypedObject[] | null): string {
  return body?.map(plainText).join("\n") ?? "";
}
