import type { TypedObject } from "@portabletext/types";
import { stegaClean } from "@sanity/client/stega";

import type { ModuleAttributes } from "./types";

const placementType = /(?:Module|Section)$/;

export const articleReservedIds = ["comments-heading"] as const;

/** Schema validation, rendering and heading allocation must agree on placement IDs. */
export function moduleAnchorId(key: string, uid?: string | null) {
  return stegaClean(uid) || `module-${key}`;
}

interface Placement extends TypedObject {
  attributes?: ModuleAttributes | null;
}

export function validateModuleAnchors(
  nodes: readonly Placement[] = [],
  reserved: readonly string[] = [],
): true | string {
  const ids = new Set(reserved);

  for (const node of nodes) {
    if (!node?._key || !placementType.test(node._type)) {
      continue;
    }

    const anchors = [moduleAnchorId(node._key, node.attributes?.uid)];

    if (node._type === "aboutSection") {
      anchors.push("about", "about-heading");
    }

    for (const id of anchors) {
      if (ids.has(id)) {
        return `The anchor "${id}" is used more than once. Give each module a different anchor.`;
      }

      ids.add(id);
    }
  }

  return true;
}
