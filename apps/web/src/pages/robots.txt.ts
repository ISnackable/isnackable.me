import { siteConfig } from "@repo/config/site";
import { filesHref } from "@repo/config/url";
import { locales } from "@repo/internationalization/locales";
import { localizedPath, routes } from "@/lib/routes";
import { siteUrl } from "@/lib/site-url";

export function GET() {
  const privatePaths = [
    "/api/",
    "/studio",
    "/monitoring",
    siteConfig.files.path,
    routes.resumePdf,
    ...locales.flatMap((locale) => [
      filesHref(locale),
      localizedPath(locale, routes.resumePdf),
    ]),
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
