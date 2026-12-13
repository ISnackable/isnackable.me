import { sanityClient } from "sanity:client";

// Never put a viewer token in the integration's public configuration.
export const client = sanityClient.withConfig({
  token: process.env.SANITY_API_READ_TOKEN || undefined,
});
