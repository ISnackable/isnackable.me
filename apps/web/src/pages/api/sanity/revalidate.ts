import { readBodyWeb } from "@arcjet/body";
import {
  decodeSignatureHeader,
  isValidSignature,
  SIGNATURE_HEADER_NAME,
} from "@sanity/webhook";
import type { APIRoute } from "astro";
import { portfolioTag } from "@/server/reader-cache";

const maxAge = 5 * 60 * 1000;
const bodyLimit = 4096;

function receipt(status: number) {
  return new Response(null, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function verifyPublishEvent(request: Request, secret: string) {
  const signature = request.headers.get(SIGNATURE_HEADER_NAME);
  if (!(signature && request.body)) {
    return false;
  }
  try {
    const { timestamp } = decodeSignatureHeader(signature);
    if (Math.abs(Date.now() - timestamp) > maxAge) {
      return false;
    }
    const raw = await readBodyWeb(request.body, { limit: bodyLimit });
    return await isValidSignature(raw, signature, secret);
  } catch {
    return false;
  }
}

export const POST: APIRoute = async ({ cache, request }) => {
  const secret = process.env.SANITY_WEBHOOK_SECRET;
  if (!(secret && cache.enabled)) {
    return receipt(503);
  }
  if (!(await verifyPublishEvent(request, secret))) {
    return receipt(401);
  }
  // Navigation, settings and translation relationships span multiple pages.
  // Never let request data specify which tags or paths to purge.
  const started = Date.now();
  try {
    await cache.invalidate({ tags: [portfolioTag] });
    return receipt(204);
  } catch {
    console.warn({
      operation: "sanity.purge",
      outcome: "failed",
      durationMs: Date.now() - started,
    });
    return receipt(503);
  }
};
