import { afterEach, beforeEach, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  sentryInit: vi.fn(),
  session: vi.fn(() => "session"),
  replay: vi.fn(() => "replay"),
  logging: vi.fn(() => "logging"),
}));

vi.mock("@sentry/browser", () => ({
  init: mocks.sentryInit,
  browserTracingIntegration: mocks.session,
  replayIntegration: mocks.replay,
  consoleLoggingIntegration: mocks.logging,
}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});
const dsn = "https://public@example.com/1";

test("unconfigured monitoring does not initialize Sentry", async () => {
  const { initializeSentry } = await import("@repo/observability/client");
  expect(initializeSentry()).toBeUndefined();
  expect(mocks.sentryInit).not.toHaveBeenCalled();
});

test("Sentry initializes once and preserves collection settings", async () => {
  vi.stubEnv("NODE_ENV", "production");
  const { initializeSentry } = await import("@repo/observability/client");
  await Promise.all([initializeSentry(dsn), initializeSentry(dsn)]);
  expect(mocks.sentryInit).toHaveBeenCalledTimes(1);
  expect(mocks.sentryInit).toHaveBeenCalledWith(
    expect.objectContaining({
      dsn: "https://public@example.com/1",
      tracesSampleRate: 0.1,
      traceLifecycle: "static",
      dataCollection: expect.objectContaining({
        userInfo: false,
        cookies: false,
      }),
    })
  );
  expect(mocks.replay).toHaveBeenCalledWith({
    maskAllText: true,
    blockAllMedia: true,
  });
});
afterEach(() => vi.unstubAllEnvs());
test("failed Sentry initialization leaves startup usable and can retry", async () => {
  mocks.sentryInit.mockImplementationOnce(() => {
    throw new Error("Monitoring unavailable");
  });
  const { initializeSentry } = await import("@repo/observability/client");
  await expect(initializeSentry(dsn)).resolves.toBeUndefined();
  await initializeSentry(dsn);
  expect(mocks.sentryInit).toHaveBeenCalledTimes(2);
});
