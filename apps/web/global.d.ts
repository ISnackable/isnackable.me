// biome-ignore lint/style/noNamespace: Astro types request locals through the global App namespace.
declare namespace App {
  interface Locals {
    dictionary: import("@repo/internationalization").PortfolioDictionary;
    draft: boolean;
    locale: import("@repo/internationalization/locales").Locale;
    readerLayout?: ReturnType<
      typeof import("./src/server/reader-layout").getReaderLayout
    >;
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
  export const waitUntil: typeof CloudflareWorkersModule.waitUntil;
}
