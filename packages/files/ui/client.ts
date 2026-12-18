import { FilesError } from "../contracts/errors";
import type { FilesErrorCode } from "../contracts/types";

export async function fetchFilesJson<T>(
  url: string,
  signal?: AbortSignal
): Promise<T> {
  const response = await fetch(url, { signal, redirect: "error" });
  if (!response.ok) {
    const body: { error?: FilesErrorCode } | null = await response
      .json()
      .catch(() => null);
    throw new FilesError(body?.error ?? "unavailable");
  }
  return await response.json();
}
