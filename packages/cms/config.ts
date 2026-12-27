type PublicMeta = ImportMeta & {
  env?: { PUBLIC_SANITY_PROJECT_ID?: string; PUBLIC_SANITY_DATASET?: string };
};

// Astro inlines these two settings in islands. Node image capture scripts
// read the same variables from their process environment.
export function getSanityConfig() {
  const fallback = typeof process === "undefined" ? undefined : process.env;
  return {
    PUBLIC_SANITY_PROJECT_ID:
      (import.meta as PublicMeta).env?.PUBLIC_SANITY_PROJECT_ID ??
      fallback?.PUBLIC_SANITY_PROJECT_ID ??
      "",
    PUBLIC_SANITY_DATASET:
      (import.meta as PublicMeta).env?.PUBLIC_SANITY_DATASET ??
      fallback?.PUBLIC_SANITY_DATASET ??
      "production",
  };
}
