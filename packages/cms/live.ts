import { AsyncLocalStorage } from "node:async_hooks";
import type { ClientReturn, QueryParams } from "@sanity/client";
import { client } from "./client";
import {
  type PreviewPerspective,
  previewCookie,
  privatePreviewResponse,
  verifyPreviewSession,
} from "./preview-session";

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
}

const requests = new AsyncLocalStorage<RequestState>();

export async function withSanity(
  cookies: Cookies,
  next: () => Promise<Response>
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
  };
  const response = await requests.run(state, next);
  // A failed read may still render useful fallback HTML or a share card.
  // Opt out before middleware can apply a public edge TTL.
  if (state.degraded) {
    response.headers.set("Cache-Control", "private, no-store");
  }
  return preview ? privatePreviewResponse(response) : response;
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
    // Do not refill a purged Cloudflare entry from a stale Sanity CDN edge.
    useCdn: !(preview || process.env.SANITY_WEBHOOK_SECRET),
  } as const;
  const key = JSON.stringify([query, params, options]);
  let result = state?.queries.get(key);
  if (!result) {
    const started = Date.now();
    result = (state?.reader ?? client)
      .fetch(query, params, options)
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
