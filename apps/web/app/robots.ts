import { siteConfig } from "@repo/config/site";
import { filesHref } from "@repo/config/url";
import { locales } from "@repo/internationalization/locales";
import type { MetadataRoute } from "next";
import { localizedPath, routes } from "@/lib/routes";
import { siteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/studio",
        "/monitoring",
        siteConfig.files.path,
        routes.resumePdf,
        ...locales.flatMap((locale) => [
          filesHref(locale),
          localizedPath(locale, routes.resumePdf),
        ]),
      ],
    },
    sitemap: new URL("/sitemap.xml", siteUrl).href,
  };
}
