import {
  collectionForSegment,
  isContentSlug,
  previewPrefix,
  routes,
} from "@repo/config/routes";
import { isLocale } from "@repo/internationalization/locales";

const queryOrFragment = /[?#]/;

/** Limit preview rewrites to localized reader pages, excluding Files, APIs and share images. */
export function readerLocale(path: string) {
  const [root, locale, section, slug, rest] = path.split("/");
  if (root !== "" || !isLocale(locale) || rest !== undefined) {
    return;
  }
  if (section === undefined || (`/${section}` === routes.resume && !slug)) {
    return locale;
  }
  const collection = collectionForSegment(section);
  if (collection && (slug === undefined || isContentSlug(collection, slug))) {
    return locale;
  }
}

export function readerHref(
  href: string,
  preview: App.Locals["preview"] | boolean
) {
  return preview && readerLocale(href.split(queryOrFragment, 1)[0])
    ? previewPrefix + href
    : href;
}

/** Resolve author-entered links against the page before applying preview routing. */
export function richTextHref(
  href: string,
  page: URL,
  preview: App.Locals["preview"]
) {
  const target = href && URL.parse(href, page);
  if (
    !target ||
    target.username ||
    target.password ||
    !["http:", "https:", "mailto:"].includes(target.protocol)
  ) {
    return;
  }
  if (
    preview &&
    target.origin === page.origin &&
    readerLocale(target.pathname)
  ) {
    return previewPrefix + target.pathname + target.search + target.hash;
  }
  return href;
}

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
