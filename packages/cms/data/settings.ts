import { SETTINGS_QUERY } from "../queries/settings";
import { sanityFetch } from "../server/fetch";

export function getSettings(perspective?: "published") {
  return sanityFetch(SETTINGS_QUERY, {
    operation: "sanity.settings",
    perspective,
  }).catch(() => null);
}
