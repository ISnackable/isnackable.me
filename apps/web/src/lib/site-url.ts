import { getBaseUrl } from "@repo/config/base-url";

export const siteUrl = getBaseUrl(
  process.env.PUBLIC_WEB_URL ?? import.meta.env.PUBLIC_WEB_URL
);
