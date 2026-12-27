import { syncTagInvalidateEventHandler } from "@sanity/functions";
import { encodeSignatureHeader, SIGNATURE_HEADER_NAME } from "@sanity/webhook";
import { maxBatchBytes, maxBatchTags } from "../../sync-tags";

const requestTimeout = 5000;
// Workers Cache uses the Free token bucket (five purges/minute on every plan).
const backoff = [0, 12_000, 24_000];

async function purge(
  url: URL,
  secret: string,
  syncTags: string[],
  deadline: number
) {
  const body = JSON.stringify({ syncTags });
  if (Buffer.byteLength(body) > maxBatchBytes) {
    return false;
  }

  // biome-ignore-start lint/performance/noAwaitInLoops: Wait for each purge before retrying.
  for (const delay of backoff) {
    if (Date.now() + delay + requestTimeout > deadline) {
      return false;
    }
    if (delay) {
      await new Promise((resolve) => {
        setTimeout(resolve, delay);
      });
    }
    const signature = await encodeSignatureHeader(body, Date.now(), secret);
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        [SIGNATURE_HEADER_NAME]: signature,
      },
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(requestTimeout),
    }).catch(() => undefined);
    if (response?.status === 204) {
      return true;
    }
    if (
      response &&
      response.status < 500 &&
      response.status !== 429 &&
      response.status !== 408
    ) {
      return false;
    }
  }
  // biome-ignore-end lint/performance/noAwaitInLoops: Retries are sequential.
  return false;
}

async function invalidate(syncTags: string[]) {
  const endpoint = process.env.SANITY_REVALIDATE_URL;
  const secret = process.env.SANITY_REVALIDATE_SECRET;
  const url = endpoint && URL.parse(endpoint);
  if (!secret || !url || url.protocol !== "https:") {
    return false;
  }
  // Reserve the last 15 seconds of the Function for Sanity's callback.
  const deadline = Date.now() + 75_000;
  const tags = [...new Set(syncTags)];
  for (let offset = 0; offset < tags.length; offset += maxBatchTags) {
    const batch = tags.slice(offset, offset + maxBatchTags);
    // biome-ignore lint/performance/noAwaitInLoops: Serialize batches against the same purge quota.
    if (!(await purge(url, secret, batch, deadline))) {
      return false;
    }
  }
  return true;
}

export const handler = syncTagInvalidateEventHandler(
  async ({ event, done }) => {
    const { syncTags } = event.data;
    try {
      const accepted = await invalidate(syncTags).catch(() => false);
      if (!accepted) {
        console.error({
          operation: "sanity.revalidate",
          outcome: "failed",
          tagCount: syncTags.length,
        });
      }
    } finally {
      // Release waitFor=function subscribers even when the Worker is unavailable.
      try {
        const response = await done(syncTags);
        if (!response.ok) {
          console.error({
            operation: "sanity.done",
            outcome: "failed",
            status: response.status,
          });
        }
      } catch {
        console.error({ operation: "sanity.done", outcome: "failed" });
      }
    }
  }
);
