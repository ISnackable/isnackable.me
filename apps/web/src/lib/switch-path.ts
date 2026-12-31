import { collectionForSegment, routes } from "@repo/config/routes";
import type { Locale } from "@repo/internationalization/locales";
import { getPathnameWithoutLocale } from "@repo/internationalization/localized-pathname";

const detailPath = /^\/([^/]+)\/[^/]+\/?$/;

function detailCollection(path: string) {
  const match = detailPath.exec(path);
  return match && collectionForSegment(match[1]);
}

/** Keep translated deep links when available; otherwise show that locale's index. */
export function getPortfolioLanguageSwitchPath(
  pathname: string,
  targetLocale: Locale,
  alternate?: string
) {
  const collection = detailCollection(pathname);
  if (!collection) {
    return pathname;
  }
  if (alternate) {
    try {
      const url = new URL(alternate, "https://local.invalid");
      const translatedPath = getPathnameWithoutLocale(
        url.pathname,
        targetLocale
      );
      if (translatedPath && detailCollection(translatedPath) === collection) {
        return translatedPath;
      }
    } catch {
      // A malformed alternate must not produce a broken language switch.
    }
  }
  return collection === "legal" ? "/" : routes[collection];
}
