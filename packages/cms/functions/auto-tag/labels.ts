export function uniqueLabels(value: unknown, lowercase = false): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set<string>();
  return value.flatMap((tag) => {
    if (typeof tag !== "string") {
      return [];
    }
    const trimmed = tag.trim();
    const key = trimmed.toLowerCase();
    if (!key || seen.has(key)) {
      return [];
    }
    seen.add(key);
    return [lowercase ? key : trimmed];
  });
}

/** Retain curated spelling. Only newly generated blog tags use lowercase. */
export function mergeLabels(
  existing: readonly string[],
  suggestions: unknown,
  field: "tags" | "technologies"
): string[] {
  const generated = uniqueLabels(suggestions, field === "tags").slice(0, 3);
  if (
    !Array.isArray(suggestions) ||
    (suggestions.length && !generated.length)
  ) {
    throw new Error("Tag generation returned no valid tags.");
  }
  return uniqueLabels([...existing, ...generated]);
}
