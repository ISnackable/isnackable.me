import { maxBatchBytes } from "@repo/cms/sync-tags";
import { encodeSignatureHeader, SIGNATURE_HEADER_NAME } from "@sanity/webhook";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { revalidate } from "@/server/revalidate";

const secret = "test-publish-signing-secret";
const body = JSON.stringify({ syncTags: ["s1:abc+/", "s1:post", "s1:post"] });

async function publish(payload = body, signature?: string) {
  return new Request("https://example.com/api/sanity/revalidate", {
    body: payload,
    headers: {
      [SIGNATURE_HEADER_NAME]:
        signature ?? (await encodeSignatureHeader(payload, Date.now(), secret)),
    },
    method: "POST",
  });
}

const purges: unknown[] = [];
const cache = {
  purge(options: unknown) {
    purges.push(options);
    return Promise.resolve({ success: true, errors: [] });
  },
};

beforeEach(() => {
  purges.length = 0;
  vi.stubEnv("SANITY_REVALIDATE_SECRET", secret);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

test("only signed, deduplicated dependencies reach the Worker purge API", async () => {
  const response = await revalidate(await publish(), cache);
  expect(response.status).toBe(204);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(purges).toEqual([{ tags: ["s1:abc+/", "s1:post"] }]);
});

test("missing provider or secret disables purging", async () => {
  expect((await revalidate(await publish())).status).toBe(503);
  vi.stubEnv("SANITY_REVALIDATE_SECRET", "");
  expect((await revalidate(await publish(), cache)).status).toBe(503);
  expect(purges).toEqual([]);
});

test("Cloudflare rejection and exceptions both signal a retryable failure", async () => {
  const rejected = await revalidate(await publish(), {
    purge: () =>
      Promise.resolve({
        success: false,
        errors: [{ code: 1, message: "rejected" }],
      }),
  });
  expect(rejected.status).toBe(503);
  const failed = await revalidate(await publish(), {
    purge: () => Promise.reject(new Error("unavailable")),
  });
  expect(failed.status).toBe(503);
});

test("checks the exact signed payload and bounds bytes without content-length", async () => {
  const signature = await encodeSignatureHeader(body, Date.now(), secret);
  const wrong = await encodeSignatureHeader(body, Date.now(), "wrong");
  const requests = await Promise.all([
    publish(body, wrong),
    publish(body, ""),
    publish(body, "forged"),
    publish(`${body} `, signature),
    publish(`\uFEFF${body}`, signature),
    publish("あ".repeat(5500)),
  ]);
  const responses = await Promise.all(
    requests.map((request) => revalidate(request, cache))
  );
  expect(responses.map(({ status }) => status)).toEqual([
    401, 401, 401, 401, 401, 401,
  ]);
  expect(purges).toEqual([]);
});

test.each([
  [maxBatchBytes, 204, 1],
  [maxBatchBytes + 1, 401, 0],
])(
  "enforces the signed batch limit across chunks at %i bytes",
  async (size, status, count) => {
    const payload = body.padEnd(size);
    const signed = await publish(payload);
    const bytes = new TextEncoder().encode(payload);
    const init = {
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(bytes.subarray(0, maxBatchBytes - 1));
          controller.enqueue(bytes.subarray(maxBatchBytes - 1));
          controller.close();
        },
      }),
      duplex: "half",
    } as const;
    const request = new Request(signed, init);
    expect(request.headers.has("Content-Length")).toBe(false);
    expect((await revalidate(request, cache)).status).toBe(status);
    expect(purges).toHaveLength(count);
  }
);

test("cancels a stalled webhook before reading any data", async () => {
  const signed = await publish();
  let cancelled = false;
  const init = {
    body: new ReadableStream<Uint8Array>({
      cancel() {
        cancelled = true;
      },
    }),
    duplex: "half",
  } as const;
  vi.useFakeTimers();
  const response = revalidate(new Request(signed, init), cache);
  await vi.advanceTimersByTimeAsync(100);
  expect((await response).status).toBe(401);
  expect(cancelled).toBe(true);
  expect(purges).toEqual([]);
});

test.each([-360_000, 360_000])(
  "rejects signatures outside the time window (%i)",
  async (offset) => {
    const signature = await encodeSignatureHeader(
      body,
      Date.now() + offset,
      secret
    );
    expect(
      (await revalidate(await publish(body, signature), cache)).status
    ).toBe(401);
    expect(purges).toEqual([]);
  }
);

test.each([
  "{",
  '{"_id":"post-1"}',
  '{"syncTags":[]}',
  '{"syncTags":["s1:ok"],"purgeEverything":true}',
  '{"syncTags":["s1:ok"],"pathPrefixes":["/"]}',
  '{"syncTags":["s1:ok","astro-path:/en"]}',
  '{"syncTags":["s1:one,s1:two"]}',
  '{"syncTags":["s1:"]}',
  '{"syncTags":["s1:bad tag"]}',
  '{"syncTags":[123]}',
  JSON.stringify({
    syncTags: Array.from({ length: 101 }, (_, index) => `s1:${index}`),
  }),
])("rejects malformed or out-of-scope signed batch %#", async (payload) => {
  expect((await revalidate(await publish(payload), cache)).status).toBe(400);
  expect(purges).toEqual([]);
});
