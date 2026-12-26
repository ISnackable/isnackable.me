// Astro normalizes params with decodeURI, which leaves reserved characters
// escaped. Decode the original /:locale/:collection/:slug segment exactly once.
export function getContentSlug(request: Request) {
  const slug = new URL(request.url).pathname.split("/")[3];
  if (!slug) {
    return null;
  }
  try {
    return decodeURIComponent(slug);
  } catch {
    return null;
  }
}
