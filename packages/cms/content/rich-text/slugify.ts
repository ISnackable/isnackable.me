/**
 * Slugify a string for use as a DOM element ID (heading anchors).
 *
 * Matches GitHub-style anchor generation closely enough for the TOC:
 * lowercase, spaces → hyphens, retain letters and numbers in every language.
 */
export const slugify = (input: string): string =>
  input
    .toLowerCase()
    .trim()
    .replaceAll(/[^\p{L}\p{N}\s_-]/gu, "")
    .replaceAll(/[\s_]+/g, "-")
    .replaceAll(/-+/g, "-")
    .replaceAll(/^-|-$/g, "");
