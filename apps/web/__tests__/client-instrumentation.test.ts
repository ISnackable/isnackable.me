import { getMeasurementId, getSentryDsn } from "@repo/observability/analytics";
import { browserError } from "@repo/observability/options";
import { beforeEach, expect, test, vi } from "vitest";
import Analytics from "@/components/Analytics.astro";
import { render } from "./render";

const mocks = vi.hoisted(() => ({
  sentryInit: vi.fn(),
}));

vi.mock("@sentry/browser", () => ({
  init: mocks.sentryInit,
  globalHandlersIntegration: () => ({ name: "GlobalHandlers" }),
}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});
const dsn = "https://public@example.com/1";

test("analytics accepts only measurement identifiers and public DSNs", () => {
  expect(getMeasurementId(" G-ABC1234567 ")).toBe("G-ABC1234567");
  expect(getMeasurementId("G-ABC1234567&key=private")).toBeUndefined();
  expect(getMeasurementId("   ")).toBeUndefined();
  expect(getSentryDsn(" https://public@example.com/sentry/1 ")).toBe(
    "https://public@example.com/sentry/1"
  );
  expect(getSentryDsn("https://public:private@example.com/1")).toBeUndefined();
  expect(
    getSentryDsn("https://public@example.com/1?token=secret")
  ).toBeUndefined();
  expect(getSentryDsn("https://example.com/1")).toBeUndefined();
  expect(getSentryDsn("https://public@example.com/no-project")).toBeUndefined();
});

test("GA uses Partytown and excludes query strings, fragments and referrers", async () => {
  const html = await render(Analytics, { analytics: "G-ABC1234567" });
  expect(html).toContain('type="text/partytown"');
  expect(html).toContain("gtag/js?id=G-ABC1234567");
  expect(html).toContain('const analytics = "G-ABC1234567"');
  expect(html).toContain("page_location: location.origin + location.pathname");
  expect(html).toContain('page_referrer: ""');
  expect(html).toContain('analytics_storage: "denied"');
  expect(html.indexOf('gtag("consent"')).toBeLessThan(
    html.indexOf('gtag("config"')
  );
});

test("unconfigured monitoring does not initialize Sentry", async () => {
  const { initializeSentry } = await import("@repo/observability/client");
  expect(initializeSentry()).toBeUndefined();
  expect(initializeSentry("invalid")).toBeUndefined();
  expect(initializeSentry("   ")).toBeUndefined();
  expect(mocks.sentryInit).not.toHaveBeenCalled();
});

test("Sentry initializes once with only global error handlers", async () => {
  const { initializeSentry } = await import("@repo/observability/client");
  await Promise.all([initializeSentry(dsn), initializeSentry(dsn)]);
  expect(mocks.sentryInit).toHaveBeenCalledTimes(1);
  expect(mocks.sentryInit).toHaveBeenCalledWith(
    expect.objectContaining({
      dsn: "https://public@example.com/1",
      defaultIntegrations: false,
      integrations: [{ name: "GlobalHandlers" }],
      beforeSend: expect.any(Function),
      dataCollection: expect.objectContaining({
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        urlQueryParams: false,
      }),
    })
  );
});

test("reports retain build locations without URLs, credentials or console data", () => {
  const url = "https://private.example/api/draft-mode/enable?secret=private";
  const report = browserError({
    type: undefined,
    message: url,
    request: { url, headers: { Authorization: "private" } },
    breadcrumbs: [{ message: "private" }],
    exception: {
      values: [
        {
          type: "TypeError",
          value: url,
          stacktrace: {
            frames: [
              { filename: url },
              {
                filename:
                  "https://private.example/_astro/widget.hash.js?private",
                lineno: 12,
                colno: 34,
                vars: { token: "private" },
              },
            ],
          },
        },
      ],
    },
  });
  expect(JSON.stringify(report)).not.toContain("private");
  expect(report?.exception?.values?.[0]).toMatchObject({
    type: "TypeError",
    stacktrace: {
      frames: [
        {},
        { filename: "/_astro/widget.hash.js", lineno: 12, colno: 34 },
      ],
    },
  });
  expect(browserError({ type: undefined, message: url })).toBeNull();
});

test("failed Sentry initialization leaves startup usable and can retry", async () => {
  mocks.sentryInit.mockImplementationOnce(() => {
    throw new Error("Monitoring unavailable");
  });
  const { initializeSentry } = await import("@repo/observability/client");
  await expect(initializeSentry(dsn)).resolves.toBeUndefined();
  await initializeSentry(dsn);
  expect(mocks.sentryInit).toHaveBeenCalledTimes(2);
});
