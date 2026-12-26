import { sanityFetch } from "../live";
import { SETTINGS_QUERY } from "../queries/settings";

export function getSettings(perspective?: "published") {
  return sanityFetch(SETTINGS_QUERY, {
    operation: "sanity.settings",
    perspective,
  }).catch(() => null);
}
