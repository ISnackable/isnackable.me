// biome-ignore lint/style/noNamespace: Astro types request locals through the global App namespace.
declare namespace App {
  interface Locals {
    dictionary: import("@repo/internationalization").PortfolioDictionary;
    draft: boolean;
    locale: import("@repo/internationalization/locales").Locale;
  }
}
declare module "cloudflare:workers" {
  export const env: { ASSETS: { fetch(url: string): Promise<Response> } };
  export function waitUntil(task: Promise<unknown>): void;
}
