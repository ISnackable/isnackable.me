import {
  localizedPath,
  previewPrefix,
  routes,
  studioPrefix,
} from "@repo/config/routes";
import { locales } from "@repo/internationalization/locales";
import { siteUrl } from "@/lib/site-url";

export function GET() {
  const privatePaths = [
    "/api/",
    studioPrefix,
    previewPrefix,
    routes.files,
    ...locales.map((locale) => localizedPath(locale, routes.files)),
  ];
  return new Response(
    [
      "User-Agent: *",
      "Allow: /",
      ...privatePaths.map((path) => `Disallow: ${path}`),
      "",
      `Sitemap: ${new URL("/sitemap.xml", siteUrl).href}`,
      "",
    ].join("\n"),
    { headers: { "Content-Type": "text/plain; charset=utf-8" } }
  );
}
