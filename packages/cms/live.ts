import { AsyncLocalStorage } from "node:async_hooks";
import type { ClientReturn, QueryParams } from "@sanity/client";
import { client } from "./client";
import {
  type PreviewPerspective,
  previewCookie,
  privatePreviewResponse,
  verifyPreviewSession,
} from "./preview-session";
import { hasSyncTags } from "./sync-tags";

interface Cookies {
  get(name: string): { value: string } | undefined;
}

export interface FetchOptions {
  perspective?: "published";
  stega?: boolean;
}

interface RequestState {
  degraded: boolean;
  preview?: PreviewPerspective;
  queries: Map<string, Promise<unknown>>;
  reader: typeof client;
  tags: Set<string>;
}

const requests = new AsyncLocalStorage<RequestState>();

export async function withSanity(
  cookies: Cookies,
  next: () => Promise<Response>,
  onCacheable?: (response: Response, tags: string[]) => void
) {
  const session = cookies.get(previewCookie)?.value;
  const token = process.env.SANITY_API_READ_TOKEN;
  const preview =
    session && token ? await verifyPreviewSession(session, token) : undefined;
  const reader = preview ? client.withConfig({ token, useCdn: false }) : client;
  const state: RequestState = {
    preview,
    reader,
    queries: new Map(),
    degraded: false,
    tags: new Set(),
  };
  const response = await requests.run(state, next);
  if (preview) {
    return privatePreviewResponse(response);
  }
  // A failed read may still render useful fallback HTML or a share card.
  if (state.degraded) {
    response.headers.set("Cache-Control", "private, no-store");
  } else if (state.tags.size) {
    onCacheable?.(response, [...state.tags]);
  }
  return response;
}

export function isDraftMode() {
  return Boolean(requests.getStore()?.preview);
}

/** Share identical data reads only within one SSR request (layout, SEO, page). */
export async function cachedSanity<const Query extends string>({
  operation = "sanity.query",
  query,
  params = {},
  perspective,
  stega,
}: FetchOptions & { query: Query; operation?: string; params?: QueryParams }) {
  const state = requests.getStore();
  const preview = state?.preview;
  const options = {
    perspective:
      perspective === "published" || !preview ? "published" : preview,
    stega: Boolean(preview && perspective !== "published" && stega !== false),
    useCdn: !preview,
    filterResponse: false,
    returnQuery: false,
    // Revalidate stale API CDN content before refilling a purged reader page.
    cacheMode: preview ? undefined : "noStale",
  } as const;
  const key = JSON.stringify([query, params, options]);
  let result = state?.queries.get(key);
  if (!result) {
    const started = Date.now();
    result = (state?.reader ?? client)
      .fetch(query, params, options)
      .then(({ result: data, syncTags }) => {
        if (!state || preview) {
          return data;
        }
        if (data === undefined || !hasSyncTags(syncTags)) {
          state.degraded = true;
          console.warn({ operation, outcome: "incomplete" });
          return data;
        }
        for (const tag of syncTags) {
          state.tags.add(tag);
        }
        return data;
      })
      .catch((error: unknown) => {
        if (state) {
          state.degraded = true;
        }
        // Log once per deduplicated read, without GROQ, document values or credentials.
        console.warn({
          operation,
          outcome: "failed",
          durationMs: Date.now() - started,
        });
        throw error;
      });
    state?.queries.set(key, result);
  }
  return { data: (await result) as ClientReturn<Query> };
}
