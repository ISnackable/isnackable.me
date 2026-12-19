import { cachedSanity, type FetchOptions } from "../live";

import { SETTINGS_QUERY } from "../queries/settings";
import type { SETTINGS_QUERY_RESULT } from "../sanity.types";

export const settings = {
  get: async (options?: FetchOptions): Promise<SETTINGS_QUERY_RESULT> => {
    try {
      const { data } = await cachedSanity({
        ...options,
        operation: "sanity.settings",
        query: SETTINGS_QUERY,
        params: {},
      });
      return data;
    } catch {
      return null;
    }
  },
};
