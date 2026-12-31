import type { TypedObject } from "@portabletext/types";

import type { ModuleAttributes } from "../../modules/types";

/** Minimum shape needed by text analysis; visual modules have no span children. */
export interface RichTextNode extends TypedObject {
  asset?: object | null;
  attributes?: ModuleAttributes | null;
  caption?: string | null;
  children?: { _type?: string; text?: string }[] | null;
  style?: string | null;
}
