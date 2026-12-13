import { sitemap } from "@repo/cms";
import { locales } from "@repo/internationalization/locales";
import { siteUrl } from "@/lib/site-url";

// The CMS supplies document URLs, including legal pages. The legal index redirects.
const staticRoutes = ["", "blog", "projects", "resume"];

export async function GET() {
  const entries = await sitemap.getPaths(locales, staticRoutes);
  const urls = entries.map(({ href, _updatedAt }) => {
    const location = new URL(href, siteUrl).href.replaceAll("&", "&amp;");
    const lastModified = _updatedAt
      ? `<lastmod>${new Date(_updatedAt).toISOString()}</lastmod>`
      : "";
    return `<url><loc>${location}</loc>${lastModified}</url>`;
  });

  return new Response(
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls,
      "</urlset>",
    ].join("\n"),
    { headers: { "Content-Type": "application/xml; charset=utf-8" } }
  );
}
