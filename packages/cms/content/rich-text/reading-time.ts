import type { TypedObject } from "@portabletext/types";
import { stegaClean } from "@sanity/client/stega";
import readingTime from "reading-time";
import { toPlainText } from "./plain-text";

/**
 * Use the same estimate for card text projections and full Portable Text bodies.
 *
 * Return minutes as data; UI dictionaries own the localized reading-time label.
 */
export function getReadingTime(body?: string | TypedObject[] | null): number {
  const text = stegaClean(typeof body === "string" ? body : toPlainText(body));
  if (!text.trim()) {
    return 1;
  }

  const stats = readingTime(text);
  return Math.max(1, Math.round(stats.minutes));
}
