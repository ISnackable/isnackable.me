// biome-ignore lint/style/noNamespace: Astro types request locals through the global App namespace.
declare namespace App {
  interface Locals {
    dictionary: import("@repo/internationalization/dictionaries").PortfolioDictionary;
    locale: import("@repo/internationalization/locales").Locale;
    preview?: import("@repo/cms/server/preview-session").PreviewPerspective;
  }
}
declare module "cloudflare:workers" {
  // Scope Workers types to the server module. Their ambient DOM globals
  // would otherwise override browser APIs in Astro's client scripts.
  import type {
    CloudflareWorkersModule,
    Fetcher,
  } from "@cloudflare/workers-types";
  export const env: { ASSETS: Fetcher };
  export const cache: typeof CloudflareWorkersModule.cache;
  export const waitUntil: typeof CloudflareWorkersModule.waitUntil;
}
