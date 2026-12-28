import { AsyncLocalStorage } from "node:async_hooks";
import type {
  ClientParams,
  ClientReturn,
  QueryParams,
  RawQuerylessQueryResponse,
  SanityQueries,
} from "@sanity/client";
import { syncTagList } from "../sync-tags";
import { createPreviewClient, sanityClient } from "./client";
import type { PreviewPerspective } from "./preview-session";

interface RequestState {
  preview?: PreviewPerspective;
  queries: Map<string, Promise<unknown>>;
  reader: typeof sanityClient;
  tags?: Set<string>;
}

const requests = new AsyncLocalStorage<RequestState>();

/** The page and edge cache share exactly the same published dependencies. */
export function getSyncTags() {
  const tags = requests.getStore()?.tags;
  return tags ? [...tags] : [];
}

export async function withSanity(
  preview: { token: string; perspective: PreviewPerspective } | undefined,
  next: () => Promise<Response>,
  onCacheable?: (response: Response, tags: string[]) => void
) {
  const state: RequestState = {
    preview: preview?.perspective,
    reader: preview ? createPreviewClient(preview.token) : sanityClient,
    queries: new Map(),
    tags: preview ? undefined : new Set(),
  };
  const response = await requests.run(state, next);
  if (!state.tags) {
    // A failed query can still leave a usable page or share image.
    response.headers.set("Cache-Control", "private, no-store");
  } else if (state.tags.size) {
    onCacheable?.(response, [...state.tags]);
  }
  return response;
}

/** A missing dependency on any read makes the whole render unsafe to cache. */
function recordSyncTags(
  state: RequestState | undefined,
  operation: string,
  response: RawQuerylessQueryResponse<unknown>
) {
  if (!state?.tags) {
    return;
  }
  const { data: tags } = syncTagList.safeParse(response.syncTags);
  if (response.result === undefined || !tags) {
    state.tags = undefined;
    console.warn({ operation, outcome: "incomplete" });
    return;
  }
  for (const tag of tags) {
    state.tags.add(tag);
  }
}

/** Match Sanity TypeGen and deduplicate identical reads within one render. */
export function sanityFetch<Q extends keyof SanityQueries>(
  query: Q,
  {
    operation,
    params = {},
    perspective,
  }: {
    operation: string;
    params?: ClientParams<Q>;
    perspective?: "published";
  }
): Promise<ClientReturn<Q>> {
  const state = requests.getStore();
  const preview = state?.preview;
  const options = {
    perspective: perspective ?? preview ?? "published",
    stega: Boolean(preview && !perspective),
    useCdn: !preview,
    filterResponse: false,
    returnQuery: false,
    // A stale CDN response would refill a just-purged page with old content.
    cacheMode: preview ? undefined : "noStale",
  } as const;
  const key = JSON.stringify([
    query,
    params,
    options.perspective,
    options.stega,
  ]);
  const pending = state?.queries.get(key);
  if (pending) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The key includes the exact GROQ query that determines ClientReturn<Q>.
    return pending as Promise<ClientReturn<Q>>;
  }
  const started = Date.now();
  const read = (state?.reader ?? sanityClient)
    .fetch<unknown, QueryParams, Q>(query, params, options)
    .then((response) => {
      recordSyncTags(state, operation, response);
      return response.result;
    })
    .catch((error: unknown) => {
      if (state) {
        state.tags = undefined;
      }
      console.warn({
        operation,
        outcome: "failed",
        durationMs: Date.now() - started,
      });
      throw error;
    });
  state?.queries.set(key, read);
  return read;
}
