import { FilesError } from "../contracts/errors";
import {
  type BrowsePage,
  browsePageSchema,
  errorResponseSchema,
} from "../contracts/responses";

export async function fetchBrowsePage(
  url: string,
  signal?: AbortSignal
): Promise<BrowsePage> {
  const response = await fetch(url, { signal, redirect: "error" });
  // An edge rate limit can return HTML or an empty body before the Worker runs.
  if (response.status === 429) {
    await response.body?.cancel();
    throw new FilesError("rate-limited");
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const { data } = errorResponseSchema.safeParse(body);
    throw new FilesError(data?.error ?? "unavailable");
  }
  const result = browsePageSchema.safeParse(body);
  if (!result.success) {
    throw new FilesError("unavailable");
  }
  return result.data;
}
