import { getSitemapPaths } from "@repo/cms/data/sitemap";

import { siteUrl } from "@/lib/site-url";

export async function GET() {
  const entries = await getSitemapPaths().catch(() => null);

  if (!entries) {
    return new Response("Sitemap temporarily unavailable", {
      status: 503,
      headers: { "Cache-Control": "no-store", "Retry-After": "60" },
    });
  }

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
    { headers: { "Content-Type": "application/xml; charset=utf-8" } },
  );
}
