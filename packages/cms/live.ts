import { AsyncLocalStorage } from "node:async_hooks";
import {
  type ClientPerspective,
  type ClientReturn,
  type QueryParams,
  validateApiPerspective,
} from "@sanity/client";
import {
  perspectiveCookieName,
  variantCookieName,
} from "@sanity/preview-url-secret/constants";
import { client } from "./client";
import { isPreviewSession, previewCookie } from "./preview-session";

const variantPattern = /^[\w-]+$/;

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
  const perspective = value.includes(",") ? value.split(",") : value;
  try {
    validateApiPerspective(perspective);
    return perspective === "raw" ? "drafts" : perspective;
  } catch {
    return "drafts";
  }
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
    variant: variant && variantPattern.test(variant) ? variant : undefined,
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
  if (!client) {
    throw new Error("Sanity is not configured");
  }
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
