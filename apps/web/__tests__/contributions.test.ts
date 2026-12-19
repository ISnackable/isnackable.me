import { afterEach, expect, test, vi } from "vitest";
import { fetchContributions } from "../src/lib/contributions";

afterEach(() => vi.unstubAllGlobals());

const first = new Date("2026-01-01");
const today = new Date("2026-09-14");

test("returns validated contribution data for the requested year", async () => {
  const contributions = [{ date: "2026-01-01", count: 3, level: 2 }];
  const request = vi
    .fn()
    .mockResolvedValue(Response.json({ contributions, total: { 2026: 3 } }));
  vi.stubGlobal("fetch", request);

  expect(await fetchContributions("example-user", first, today)).toEqual(
    new Map([["2026-01-01", 3]])
  );
  expect(request).toHaveBeenCalledTimes(1);
  expect(String(request.mock.calls[0][0])).toBe(
    "https://github-contributions-api.jogruber.de/v4/example-user?y=2026"
  );
});

test("preserves an empty year without inventing contributions", async () => {
  vi.stubGlobal("fetch", () =>
    Promise.resolve(Response.json({ contributions: [], total: {} }))
  );
  expect(await fetchContributions("example-user", first, today)).toEqual(
    new Map()
  );
});

test("rejects an HTTP error before treating it as contribution data", async () => {
  vi.stubGlobal("fetch", () =>
    Promise.resolve(Response.json({ error: "Unavailable" }, { status: 503 }))
  );
  await expect(
    fetchContributions("example-user", first, today)
  ).rejects.toThrow("503");
});

test("rejects an invalid successful response", async () => {
  vi.stubGlobal("fetch", () =>
    Promise.resolve(Response.json({ error: "User not found" }))
  );
  await expect(
    fetchContributions("example-user", first, today)
  ).rejects.toThrow();
});

test("the heatmap includes the previous year's contributions in a window crossing New Year", async () => {
  vi.stubGlobal("fetch", (url: URL) => {
    const date =
      url.searchParams.get("y") === "2025" ? "2025-12-31" : "2026-01-01";
    return Promise.resolve(
      Response.json({ contributions: [{ date, count: 7, level: 3 }] })
    );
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
