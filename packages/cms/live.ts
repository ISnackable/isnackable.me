import { AsyncLocalStorage } from "node:async_hooks";
import type {
  ClientParams,
  ClientReturn,
  QueryParams,
  SanityQueries,
} from "@sanity/client";
import { client } from "./client";
import type { PreviewPerspective } from "./preview-session";
import { hasSyncTags } from "./sync-tags";

interface RequestState {
  preview?: PreviewPerspective;
  queries: Map<string, Promise<unknown>>;
  reader: typeof client;
  tags?: Set<string>;
}

const requests = new AsyncLocalStorage<RequestState>();
// Keep identifiers and enum values usable as keys while preserving edit overlays on prose.
const controlFields = new Set(["area", "tone", "uid", "tags", "sectionOrder"]);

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
    reader: preview
      ? client.withConfig({
          token: preview.token,
          useCdn: false,
          stega: {
            filter: (context) =>
              !context.sourcePath.some(
                (part) => typeof part === "string" && controlFields.has(part)
              ) && context.filterDefault(context),
          },
        })
      : client,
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
    return pending as Promise<ClientReturn<Q>>;
  }
  const started = Date.now();
  const read = (state?.reader ?? client)
    .fetch<unknown, QueryParams, Q>(query, params, options)
    .then(({ result, syncTags }) => {
      if (state?.tags) {
        if (result === undefined || !hasSyncTags(syncTags)) {
          state.tags = undefined;
          console.warn({ operation, outcome: "incomplete" });
        } else {
          for (const tag of syncTags) {
            state.tags.add(tag);
          }
        }
      }
      return result;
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
