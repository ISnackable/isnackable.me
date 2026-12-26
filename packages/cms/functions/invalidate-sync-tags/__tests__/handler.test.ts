import type { SyncTagInvalidateContext } from "@sanity/functions";
import { isValidSignature, SIGNATURE_HEADER_NAME } from "@sanity/webhook";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { handler } from "../index";

const origin = "https://example.org";
const path = "/api/sanity/revalidate";
const secret = "test-revalidation-secret";
const original = getGlobalDispatcher();
let agent: MockAgent;

beforeEach(() => {
  agent = new MockAgent({ enableCallHistory: true });
  agent.disableNetConnect();
  setGlobalDispatcher(agent);
  vi.stubEnv("SANITY_REVALIDATE_SECRET", secret);
  vi.stubEnv("SANITY_REVALIDATE_URL", origin + path);
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  setGlobalDispatcher(original);
  await agent.close();
});

async function run(syncTags: string[], doneStatus = 204) {
  const acknowledgements: string[][] = [];
  await handler({
    context: {} as SyncTagInvalidateContext,
    event: { data: { syncTags } },
    done(tags) {
      acknowledgements.push(tags);
      return Promise.resolve(new Response(null, { status: doneStatus }));
    },
  });
  expect(acknowledgements).toEqual([syncTags]);
  agent.assertNoPendingInterceptors();
  return agent.getCallHistory()?.calls() ?? [];
}

function respond(status: number) {
  agent.get(origin).intercept({ method: "POST", path }).reply(status);
}

test("signs each batch and acknowledges the exact original event once", async () => {
  const tags = Array.from({ length: 101 }, (_, i) => `s1:post/+${i}`);
  respond(204);
  respond(204);
  const requests = await run([...tags, tags[0]]);
  expect(requests.map(({ body }) => JSON.parse(String(body)).syncTags)).toEqual(
    [tags.slice(0, 100), tags.slice(100)]
  );
  const signatures = await Promise.all(
    requests.map(({ body, headers }) =>
      isValidSignature(
        String(body),
        String(headers?.[SIGNATURE_HEADER_NAME]),
        secret
      )
    )
  );
  expect(signatures).toEqual([true, true]);
});

test("retries a rejected purge after a token refill and stops on acceptance", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "Date"] });
  respond(503);
  respond(204);
  const pending = run(["s1:post"]);
  await vi.waitFor(() => expect(vi.getTimerCount()).toBe(1));
  expect(agent.getCallHistory()?.calls()).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(12_000);
  expect(await pending).toHaveLength(2);
});

test("bounds retry attempts and releases the event after repeated rejection", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "Date"] });
  respond(429);
  respond(503);
  respond(503);
  const pending = run(["s1:post"]);
  await vi.waitFor(() => expect(vi.getTimerCount()).toBe(1));
  await vi.advanceTimersByTimeAsync(12_000);
  await vi.waitFor(() => expect(vi.getTimerCount()).toBe(1));
  await vi.advanceTimersByTimeAsync(24_000);
  expect(await pending).toHaveLength(3);
});

test.each([400, 401, 302])(
  "completes without retrying HTTP %i",
  async (status) => {
    respond(status);
    expect(await run(["s1:post"])).toHaveLength(1);
  }
);

test("a missing secret and a failed callback never issue a purge", async () => {
  vi.stubEnv("SANITY_REVALIDATE_SECRET", undefined);
  expect(await run(["s1:post"], 503)).toEqual([]);
});
