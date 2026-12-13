import { cachedSanity, type FetchOptions } from "../live";

import { SETTINGS_QUERY } from "../queries/settings";
import type { SETTINGS_QUERY_RESULT } from "../sanity.types";

import { enabled } from "./enabled";

export const settings = {
  get: async (options?: FetchOptions): Promise<SETTINGS_QUERY_RESULT> => {
    if (!enabled) {
      return null;
    }
    try {
      const { data } = await cachedSanity({
        ...options,
        query: SETTINGS_QUERY,
        params: {},
      });
      return data;
    } catch {
      return null;
    }
  },
};
