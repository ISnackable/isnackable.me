import {
  assertValidSignature,
  decodeSignatureHeader,
  SIGNATURE_HEADER_NAME,
} from "@sanity/webhook";
import type { cache as workerCache } from "cloudflare:workers";
import { z } from "zod";

import { maxBatchBytes, maxBatchTags, syncTagList } from "@repo/cms/sync-tags";

const maxAge = 5 * 60 * 1000;
const firstChunkTimeoutMs = 100;
const batch = z.strictObject({
  syncTags: syncTagList.max(maxBatchTags),
});

function receipt(status: number) {
  return new Response(null, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

async function readBatchBody(body: ReadableStream<Uint8Array>) {
  const bytes = new Uint8Array(maxBatchBytes);
  let length = 0;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), firstChunkTimeoutMs);

  try {
    await body.pipeTo(
      new WritableStream<Uint8Array>({
        write(chunk) {
          clearTimeout(timeout);
          // A write past the fixed buffer throws and pipeTo cancels the source.
          bytes.set(chunk, length);
          length += chunk.byteLength;
        },
      }),
      { signal: controller.signal },
    );

    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      bytes.subarray(0, length),
    );
  } finally {
    clearTimeout(timeout);
  }
}

async function signedBody(request: Request, secret: string) {
  const signature = request.headers.get(SIGNATURE_HEADER_NAME);

  if (!signature || !request.body) {
    return;
  }

  try {
    const { timestamp } = decodeSignatureHeader(signature);

    if (Math.abs(Date.now() - timestamp) > maxAge) {
      return;
    }

    const raw = await readBatchBody(request.body);

    await assertValidSignature(raw, signature, secret);

    return raw;
  } catch {
    // Malformed signatures and unreadable or oversized bodies fail closed.
    return null;
  }
}

type PurgeCache = Pick<typeof workerCache, "purge">;

export async function revalidate(request: Request, cache?: PurgeCache) {
  const secret = process.env.SANITY_REVALIDATE_SECRET;

  if (!secret || !cache) {
    return receipt(503);
  }

  const raw = await signedBody(request, secret);

  if (!raw) {
    return receipt(401);
  }

  let tags: string[];

  try {
    tags = [...new Set(batch.parse(JSON.parse(raw)).syncTags)];
  } catch {
    return receipt(400);
  }

  // Astro's provider discards the result. Cloudflare can reject a purge
  // (including rate limiting) without rejecting the promise.
  const started = Date.now();
  let codes: number[] | undefined;

  try {
    const result = await cache.purge({ tags });

    if (result.success === true) {
      return receipt(204);
    }

    codes = result.errors.map(({ code }) => code);
  } catch {
    // Never include platform error messages or request URLs in logs.
  }

  console.warn({
    operation: "sanity.purge",
    outcome: "failed",
    durationMs: Date.now() - started,
    tagCount: tags.length,
    codes,
  });

  return receipt(503);
}
