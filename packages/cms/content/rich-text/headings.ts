import { stegaClean } from "@sanity/client/stega";
import { articleReservedIds, moduleAnchorId } from "../../modules/anchors";
import { isVisualModule } from "../../modules/types";
import { blockText } from "./plain-text";
import { slugify } from "./slugify";
import type { RichTextNode } from "./types";

const headingDepth = new Map([
  ["h2", 1],
  ["h3", 2],
  ["h4", 3],
]);

/** Compute once from the whole body so rendering and contents share collision rules. */
export function getHeadingAnchors(body: readonly RichTextNode[]) {
  const used = new Set<string>([
    ...articleReservedIds,
    ...body.flatMap((block) =>
      isVisualModule(block)
        ? [moduleAnchorId(block._key, block.attributes?.uid)]
        : []
    ),
  ]);
  return body.flatMap((block) => {
    const depth = headingDepth.get(block.style ?? "");
    if (block._type !== "block" || !depth || !block.children) {
      return [];
    }
    const title = stegaClean(blockText(block));
    const base = slugify(title) || "heading";
    let id = base;
    let suffix = 1;
    while (used.has(id)) {
      suffix += 1;
      id = `${base}-${suffix}`;
    }
    used.add(id);
    return [
      {
        key: block._key,
        title,
        id,
        depth,
      },
    ];
  });
}

export interface TocItem {
  depth: number;
  title: string;
  url: string;
}

export function getTableOfContents(body?: readonly RichTextNode[]): TocItem[] {
  if (!body?.length) {
    return [];
  }

  return getHeadingAnchors(body).map(({ title, id, depth }) => ({
    title,
    url: id,
    depth,
  }));
}
