import { encodeSignatureHeader, SIGNATURE_HEADER_NAME } from "@sanity/webhook";
import { createContext } from "astro/middleware";
import { expect, test, vi } from "vitest";
import { POST, verifyPublishEvent } from "../src/pages/api/sanity/revalidate";

const secret = "test-publish-signing-secret";
const body = JSON.stringify({ _id: "post-1" });

function publish(payload: string, signature: string) {
  return new Request("https://example.com/api/sanity/revalidate", {
    body: payload,
    headers: { [SIGNATURE_HEADER_NAME]: signature },
    method: "POST",
  });
}

test("only authenticated publish events can invalidate the portfolio tag", async () => {
  const signature = await encodeSignatureHeader(body, Date.now(), secret);
  const invalidated: unknown[] = [];
  function submit(header: string) {
    const context = createContext({
      defaultLocale: "en",
      request: publish(body, header),
    });
    Object.assign(context.cache, {
      enabled: true,
      invalidate(options: unknown) {
        invalidated.push(options);
        return Promise.resolve();
      },
    });
    return POST(context);
  }

  vi.stubEnv("SANITY_WEBHOOK_SECRET", secret);
  try {
    const bad = await submit("forged");
    expect(bad.status).toBe(401);
    expect(invalidated).toEqual([]);
    const good = await submit(signature);
    expect(good.status).toBe(204);
    expect(invalidated).toEqual([{ tags: ["portfolio"] }]);
  } finally {
    vi.unstubAllEnvs();
  }
});

test("checks the exact signed payload from Sanity", async () => {
  const signature = await encodeSignatureHeader(body, Date.now(), secret);
  expect(await verifyPublishEvent(publish(body, signature), secret)).toBe(true);
  expect(await verifyPublishEvent(publish(`${body} `, signature), secret)).toBe(
    false
  );
  expect(await verifyPublishEvent(publish(body, signature), "wrong")).toBe(
    false
  );
});

test.each(["", "invalid", "t=0,v1=forged"])(
  "rejects invalid signature %s",
  async (signature) => {
    expect(await verifyPublishEvent(publish(body, signature), secret)).toBe(
      false
    );
  }
);

test.each([-360_000, 360_000])(
  "rejects signatures outside the time window (%i)",
  async (offset) => {
    const signature = await encodeSignatureHeader(
      body,
      Date.now() + offset,
      secret
    );
    expect(await verifyPublishEvent(publish(body, signature), secret)).toBe(
      false
    );
  }
);

test("bounds actual payload bytes even without a content-length", async () => {
  const payload = "あ".repeat(2048);
  const signature = await encodeSignatureHeader(payload, Date.now(), secret);
  expect(await verifyPublishEvent(publish(payload, signature), secret)).toBe(
    false
  );
});
