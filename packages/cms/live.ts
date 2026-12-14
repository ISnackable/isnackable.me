import { AsyncLocalStorage } from "node:async_hooks";
import type {
  ClientPerspective,
  ClientReturn,
  QueryParams,
} from "@sanity/client";
import {
  perspectiveCookieName,
  variantCookieName,
} from "@sanity/preview-url-secret/constants";
import { client } from "./client";
import { isPreviewSession, previewCookie } from "./preview-session";

const previewId = /^[\w-]+$/;

interface Cookies {
  get(name: string): { value: string } | undefined;
}

export interface FetchOptions {
  perspective?: ClientPerspective;
  stega?: boolean;
  variant?: string;
}

interface RequestState {
  preview?: FetchOptions;
  queries: Map<string, Promise<unknown>>;
}

const requests = new AsyncLocalStorage<RequestState>();

function readPerspective(value = "drafts"): ClientPerspective {
  if (value === "drafts" || value === "published") {
    return value;
  }
  // Sanity serializes a stack as comma-separated IDs, even for a single release.
  const stack = value.split(",");
  return stack.every((id) => id !== "raw" && previewId.test(id))
    ? stack
    : "drafts";
}

async function readPreview(
  cookies: Cookies
): Promise<FetchOptions | undefined> {
  const session = cookies.get(previewCookie)?.value;
  const token = process.env.SANITY_API_READ_TOKEN;
  if (!(session && token && (await isPreviewSession(session, token)))) {
    return;
  }
  const variant = cookies.get(variantCookieName)?.value;
  return {
    perspective: readPerspective(cookies.get(perspectiveCookieName)?.value),
    variant: variant && previewId.test(variant) ? variant : undefined,
    stega: true,
  };
}

export async function withSanity(
  cookies: Cookies,
  next: () => Promise<Response>
) {
  const preview = await readPreview(cookies);
  const response = await requests.run({ preview, queries: new Map() }, next);
  if (preview) {
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return response;
}

export function isDraftMode() {
  return Boolean(requests.getStore()?.preview);
}

export function getDynamicFetchOptions(options: FetchOptions = {}) {
  const preview = requests.getStore()?.preview;
  if (!preview || options.perspective === "published") {
    return { perspective: "published", stega: false } as const;
  }
  return { ...preview, ...options };
}

/** Share identical data reads only within one SSR request (layout, SEO, page). */
export async function cachedSanity<const Query extends string>({
  query,
  params = {},
  ...options
}: FetchOptions & { query: Query; params?: QueryParams }) {
  const queryOptions = getDynamicFetchOptions(options);
  const queries = requests.getStore()?.queries;
  const key = JSON.stringify([query, params, queryOptions]);
  let result = queries?.get(key);
  if (!result) {
    result = client.fetch(query, params, {
      ...queryOptions,
      useCdn: !isDraftMode(),
    });
    queries?.set(key, result);
  }
  return { data: (await result) as ClientReturn<Query> };
}
