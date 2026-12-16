import { getBaseUrl } from "@repo/config/base-url";

// Astro sets SITE from its build-time site configuration.
export const siteUrl = getBaseUrl(import.meta.env.SITE);
