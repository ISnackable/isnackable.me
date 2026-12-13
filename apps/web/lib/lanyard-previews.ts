import type { LanyardDictionary } from "../src/components/home/lanyard-content";
import {
  LANYARD_PREVIEW_VERSION,
  type LanyardPreviewManifest,
} from "../src/components/home/lanyard-preview";
import { lanyardPreviewKey } from "./lanyard-preview-key";

// Bundle the generated manifest into the Worker. Local dev can run before capture.
const manifests = import.meta.glob<LanyardPreviewManifest>(
  "../generated/lanyard/previews.json",
  { eager: true, import: "default" }
);
export function getLanyardPreview(
  dictionary: LanyardDictionary,
  portrait: string
) {
  return findLanyardPreview(
    manifests["../generated/lanyard/previews.json"],
    dictionary,
    portrait
  );
}

export function findLanyardPreview(
  manifest: LanyardPreviewManifest | undefined,
  dictionary: LanyardDictionary,
  portrait: string
) {
  if (manifest?.version === LANYARD_PREVIEW_VERSION) {
    const key = lanyardPreviewKey(dictionary, portrait);
    const preview = manifest.previews[key];
    return preview?.contentKey === key ? preview : undefined;
  }
}
