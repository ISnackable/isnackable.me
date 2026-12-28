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
