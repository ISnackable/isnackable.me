import { sanityClient } from "sanity:client";

export { sanityClient } from "sanity:client";

// Keep identifiers and enum values usable as keys while preserving edit overlays on prose.
const controlFields = new Set(["area", "tone", "uid", "tags", "sectionOrder"]);

/** Create a separate authenticated reader so the shared client never holds a Viewer token. */
export function createPreviewClient(token: string) {
  return sanityClient.withConfig({
    token,
    useCdn: false,
    stega: {
      filter: (context) =>
        !context.sourcePath.some(
          (part) => typeof part === "string" && controlFields.has(part)
        ) && context.filterDefault(context),
    },
  });
}
