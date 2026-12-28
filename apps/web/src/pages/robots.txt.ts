import { filesHref, previewPrefix } from "@repo/config/routes";
import { siteConfig } from "@repo/config/site";
import { locales } from "@repo/internationalization/locales";
import { siteUrl } from "@/lib/site-url";

export function GET() {
  const privatePaths = [
    "/api/",
    "/studio",
    previewPrefix,
    siteConfig.files.path,
    ...locales.map(filesHref),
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
