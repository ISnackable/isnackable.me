/** Preserve the first spelling of each label, including curated technology names. */
export function uniqueLabels(values: readonly unknown[]) {
  const labels = new Map<string, string>();

  for (const value of values) {
    if (typeof value !== "string") {
      continue;
    }

    const label = value.trim();
    const key = label.toLowerCase();

    if (label && !labels.has(key)) {
      labels.set(key, label);
    }
  }

  return [...labels.values()];
}

export function mergeLabels(
  existing: readonly string[],
  suggestions: unknown,
  field: "tags" | "technologies",
) {
  if (!Array.isArray(suggestions)) {
    throw new Error("Tag generation returned no valid tags. Expected a list.");
  }

  if (suggestions.length === 0) {
    return [...existing];
  }

  const generated = uniqueLabels(suggestions).slice(0, 3);

  if (!generated.length) {
    throw new Error("Tag generation returned no valid tags.");
  }

  const additions = field === "tags" ? generated.map((tag) => tag.toLowerCase()) : generated;

  return uniqueLabels([...existing, ...additions]);
}
