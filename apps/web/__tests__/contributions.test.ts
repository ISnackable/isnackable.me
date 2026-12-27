import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { afterEach, beforeEach, expect, test } from "vitest";
import { fetchContributions } from "@/components/home/contributions/calendar";

const originalDispatcher = getGlobalDispatcher();
let agent: MockAgent;

beforeEach(() => {
  agent = new MockAgent({ enableCallHistory: true });
  agent.disableNetConnect();
  setGlobalDispatcher(agent);
});

afterEach(async () => {
  setGlobalDispatcher(originalDispatcher);
  await agent.close();
});

function respondForYear(year: number, body: object, status = 200) {
  agent
    .get("https://github-contributions-api.jogruber.de")
    .intercept({ method: "GET", path: `/v4/example-user?y=${year}` })
    .reply(status, body);
}

const first = new Date("2026-01-01");
const today = new Date("2026-09-14");

test("returns validated contribution data for the requested year", async () => {
  const contributions = [{ date: "2026-01-01", count: 3, level: 2 }];
  respondForYear(2026, { contributions, total: { 2026: 3 } });

  expect(await fetchContributions("example-user", first, today)).toEqual(
    new Map([["2026-01-01", 3]])
  );
  agent.assertNoPendingInterceptors();
  expect(agent.getCallHistory()?.calls()).toHaveLength(1);
});

test("preserves an empty year without inventing contributions", async () => {
  respondForYear(2026, { contributions: [], total: {} });
  expect(await fetchContributions("example-user", first, today)).toEqual(
    new Map()
  );
});

test("rejects an HTTP error before treating it as contribution data", async () => {
  respondForYear(2026, { error: "Unavailable" }, 503);
  await expect(
    fetchContributions("example-user", first, today)
  ).rejects.toThrow("503");
});

test("rejects an invalid successful response", async () => {
  respondForYear(2026, { error: "User not found" });
  await expect(
    fetchContributions("example-user", first, today)
  ).rejects.toThrow();
});

test("the heatmap includes the previous year's contributions in a window crossing New Year", async () => {
  respondForYear(2025, {
    contributions: [{ date: "2025-12-31", count: 7, level: 3 }],
  });
  respondForYear(2026, {
    contributions: [{ date: "2026-01-01", count: 7, level: 3 }],
  });
  expect(
    await fetchContributions("example-user", new Date("2025-12-31"), first)
  ).toEqual(
    new Map([
      ["2025-12-31", 7],
      ["2026-01-01", 7],
    ])
  );
});
