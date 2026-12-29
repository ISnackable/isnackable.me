import { z } from "zod";

// Require a concrete dataset. Sanity also accepts wildcard Function subscriptions.
export const sanityEnvSchema = z.object({
  PUBLIC_SANITY_PROJECT_ID: z.string().regex(/^[a-z0-9-]+$/),
  PUBLIC_SANITY_DATASET: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/),
});
