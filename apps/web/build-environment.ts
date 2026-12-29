import { sanityEnvSchema } from "@repo/cms/env.ts";
import { z } from "zod";

const buildEnvironment = z.object({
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
  ...sanityEnvSchema.shape,
  ASTRO_KEY: z
    .base64()
    .refine((value) => Buffer.from(value, "base64").length === 32),
});

export function validateBuildEnvironment(
  env: Record<string, string | undefined>
) {
  const result = buildEnvironment.safeParse(env);
  if (!result.success) {
    // Report field names only. Validation errors can include the secret value.
    const invalid = result.error.issues.map((issue) => issue.path.join("."));
    throw new Error(
      `Invalid production configuration: ${[...new Set(invalid)].join(", ")}. See docs/development.md.`
    );
  }
}
