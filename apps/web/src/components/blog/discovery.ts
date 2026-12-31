import type { BlogFilters } from "@repo/cms/data/blog";

import { parsePage } from "../../lib/pagination";

export function parseBlogFilters(params: URLSearchParams): BlogFilters {
  return {
    page: parsePage(params),
    q: (params.get("q") ?? "").trim().replaceAll(/\s+/g, " ").slice(0, 100),
    tag: (params.get("tag") ?? "").trim().slice(0, 100),
  };
}
