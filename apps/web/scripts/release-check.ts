import { getGiscusConfig } from "@repo/comments/config.ts";
import { loadEnv } from "vite";
import { z } from "zod";

const release = z.object({
  PUBLIC_WEB_URL: z
    .url({ protocol: /^https$/, hostname: z.regexes.domain })
    .refine((value) => {
      const url = URL.parse(value);
      if (!url) {
        return false;
      }
      return (
        !url.hostname.endsWith(".localhost") &&
        [url.origin, `${url.origin}/`].includes(value)
      );
    }),
  PUBLIC_SANITY_PROJECT_ID: z.string().regex(/^[a-z0-9-]+$/),
  PUBLIC_SANITY_DATASET: z.literal("production"),
  ASTRO_KEY: z
    .base64()
    .refine((value) => Buffer.from(value, "base64").length === 32),
});

export function validateRelease(env: Record<string, string | undefined>) {
  const result = release.safeParse(env);
  const invalid = result.success
    ? []
    : result.error.issues.map((issue) => issue.path.join("."));
  if (!getGiscusConfig(env)) {
    invalid.push("GISCUS_*");
  }
  if (invalid.length) {
    // Never print environment values or a validation error containing the key.
    throw new Error(
      `Invalid production configuration: ${[...new Set(invalid)].join(", ")}. See docs/development.md.`
    );
  }
}

if (import.meta.main) {
  // Match Vite's public build values. Astro reads ASTRO_KEY from the shell.
  const env = loadEnv("production", process.cwd(), ["PUBLIC_", "GISCUS_"]);
  validateRelease({ ...env, ASTRO_KEY: process.env.ASTRO_KEY });
}
