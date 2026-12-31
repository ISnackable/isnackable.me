import { sanityClient } from "@repo/cms/server/client";
import {
  createPreviewSession,
  previewCookie,
  previewLifetimeSeconds,
  verifyPreviewSession,
} from "@repo/cms/server/preview-session";
import { createContext } from "astro/middleware";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readerHref, richTextHref } from "@/lib/routes";
import { GET as disable } from "@/pages/preview/disable";
import { GET as enable } from "@/pages/preview/enable";
import { POST as switchPerspective } from "@/pages/preview/perspective";

const token = "test-only-viewer-token";
const origin = "https://example.org";
const secret = {
  _id: "secret",
  _updatedAt: "2026-01-01T00:00:00.000Z",
  secret: "studio-secret",
  studioUrl: `${origin}/studio`,
};
let unavailable: boolean;
const requests: Request[] = [];

// Exercise @sanity/preview-url-secret and the client's actual authenticated request.
sanityClient.config({
  resolveFetch: () => (input, init) => {
    requests.push(new Request(input, init));
    return Promise.resolve(
      unavailable
        ? Response.json({ error: "unavailable" }, { status: 400 })
        : Response.json({ result: { private: secret } })
    );
  },
});

beforeEach(() => {
  vi.stubEnv("SANITY_API_READ_TOKEN", token);
  requests.length = 0;
  unavailable = false;
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

function entry(path = "/preview/ja/blog", perspective = "drafts") {
  const url = new URL("/preview/enable", origin);
  url.searchParams.set("sanity-preview-secret", secret.secret);
  url.searchParams.set("sanity-preview-pathname", path);
  url.searchParams.set("sanity-preview-perspective", perspective);
  return createContext({ defaultLocale: "en", request: new Request(url) });
}

function picker(session: string, perspective: unknown, source = origin) {
  return createContext({
    defaultLocale: "en",
    request: new Request(`${origin}/preview/perspective`, {
      method: "POST",
      headers: {
        origin: source,
        "content-type": "application/json",
        cookie: `${previewCookie}=${session}`,
      },
      body: JSON.stringify({ perspective }),
    }),
  });
}

test("preview fails closed on missing token, invalid secret or validation error", async () => {
  const ctx = entry();
  ctx.url.searchParams.set("sanity-preview-secret", "invalid");
  expect((await enable(ctx)).status).toBe(401);
  unavailable = true;
  const failed = await enable(ctx);
  expect(failed.status).toBe(503);
  expect(await failed.text()).not.toContain(token);
  vi.stubEnv("SANITY_API_READ_TOKEN", "");
  expect((await enable(ctx)).status).toBe(503);
  expect(ctx.cookies.has(previewCookie)).toBe(false);
});

test.each([
  ["//other.example/preview/en", "drafts"],
  ["https://other.example/preview/en", "published"],
  ["/preview/en/files", "drafts"],
  ["/preview/enable", "drafts"],
  ["/preview/ja/blog", "raw"],
  ["/preview/ja/blog", "release-a,raw"],
  ["/preview/ja/blog", "release-a,previewDrafts"],
  ["/preview/ja/blog", "release-a,,drafts"],
  ["/preview/ja/blog", "invalid/name"],
])(
  "rejects preview target %s with perspective %s",
  async (path, perspective) => {
    const ctx = entry(path, perspective);
    expect((await enable(ctx)).status).toBe(400);
    expect(ctx.cookies.has(previewCookie)).toBe(false);
  }
);

test.each([
  ["drafts", "drafts"],
  ["published", "published"],
  ["release-a,drafts", ["release-a", "drafts"]],
  ["a_single-release", ["a_single-release"]],
] as const)(
  "Presentation signs a scoped %s session and strips preview parameters",
  async (perspective, expected) => {
    const ctx = entry(
      "/preview/ja/blog/50%25?tag=astro&sanity-preview-secret=private#section",
      perspective
    );
    const response = await enable(ctx);
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe(
      `${origin}/preview/ja/blog/50%25?tag=astro#section`
    );
    expect(new URL(requests[0].url).hostname).toBe("example.api.sanity.io");
    expect(requests[0].headers.get("Authorization")).toBe(`Bearer ${token}`);
    const cookie = Array.from(ctx.cookies.headers()).join();
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Path=/preview");
    expect(cookie).toContain("Secure");
    expect(cookie).not.toContain(token);
    expect(cookie).not.toContain(secret.secret);
    const session = ctx.cookies.get(previewCookie)?.value ?? "";
    const state = await verifyPreviewSession(session, token);
    expect(state?.perspective).toEqual(expected);
  }
);

test("expired, tampered or rotated sessions cannot switch perspective", async () => {
  const session = await createPreviewSession(token, "drafts");
  const invalid = [
    "",
    `${session}broken`,
    await createPreviewSession("other-token", "published"),
    await createPreviewSession(token, "drafts", 1),
  ];
  const rejected = await Promise.all(
    invalid.map((value) => switchPerspective(picker(value, "published")))
  );
  expect(rejected.map((response) => response.status)).toEqual([
    403, 403, 403, 403,
  ]);
  expect(
    (
      await switchPerspective(
        picker(session, "published", "https://another.example")
      )
    ).status
  ).toBe(403);
});

test.for([
  "raw",
  "previewDrafts",
  [],
  ["release", 4],
  ["raw", "drafts"],
  ["release", ""],
  ["release,other"],
  "invalid/name",
  {},
  null,
])("rejects malformed picker value %#", async (invalid) => {
  const session = await createPreviewSession(token, "drafts");
  const ctx = picker(session, invalid);
  expect((await switchPerspective(ctx)).status).toBe(400);
  expect([...ctx.cookies.headers()]).toEqual([]);
});

test("switching perspective preserves the original signed expiration", async () => {
  vi.useFakeTimers();
  const session = await createPreviewSession(token, "drafts");
  const expiresAt = Math.floor(Date.now() / 1000) + previewLifetimeSeconds;
  vi.advanceTimersByTime(30_000);
  const selected = ["release-1", "drafts"];
  const ctx = picker(session, selected);
  expect((await switchPerspective(ctx)).status).toBe(204);
  const next = ctx.cookies.get(previewCookie)?.value ?? "";
  expect(await verifyPreviewSession(next, token)).toEqual({
    perspective: selected,
    expiresAt,
  });
  vi.advanceTimersByTime(previewLifetimeSeconds * 1000);
  expect(await verifyPreviewSession(next, token)).toBeUndefined();
});

test.each([
  ["/preview/zh/blog/50%25?page=2", "/zh/blog/50%25?page=2"],
  ["/preview//other.example", "/"],
  [String.raw`/preview/\other.example`, "/"],
  ["https://other.example/preview/en", "/"],
  ["/preview/disable", "/"],
])(
  "exit clears the scoped session and safely redirects %s",
  async (path, expected) => {
    const url = new URL("/preview/disable", origin);
    url.searchParams.set("redirect", path);
    const ctx = createContext({
      defaultLocale: "en",
      request: new Request(url),
    });
    const response = await disable(ctx);
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe(expected);
    expect(Array.from(ctx.cookies.headers()).join()).toContain("Path=/preview");
  }
);

test.each([
  [
    "https://example.org/ja/blog/a%2Fb?ref=home#intro",
    "/preview/ja/blog/a%2Fb?ref=home#intro",
  ],
  ["../projects/demo", "/preview/en/projects/demo"],
  ["/en/blog", "/preview/en/blog"],
  ["https://other.example/en/blog", "https://other.example/en/blog"],
  ["/preview/zh", "/preview/zh"],
  ["/en/files", "/en/files"],
  ["mailto:editor@example.org", "mailto:editor@example.org"],
])("preview resolves Portable Text links from %s", (href, expected) => {
  const page = new URL("https://example.org/en/blog/article");
  expect(
    richTextHref(href, page, {
      perspective: "drafts",
      path: "/preview/ja/blog",
    })
  ).toBe(expected);
  expect(richTextHref(href, page, undefined)).toBe(href);
});

test("only localized reader links stay in preview", () => {
  for (const path of [
    "/ja",
    "/en/blog?page=2",
    "/zh/legal/notice#terms",
    "/ja/legal/opengraph-image",
    "/en/resume",
    "/ja/projects/foo%2Fbar",
  ]) {
    expect(
      readerHref(path, { perspective: "published", path: "/preview/ja" })
    ).toBe(`/preview${path}`);
    expect(readerHref(path, undefined)).toBe(path);
  }
  for (const path of [
    "/api/files",
    "/en/files",
    "/en/files/opengraph-image",
    "/studio",
    "/preview/ja",
    "//other.example",
    "#intro",
    "/en/blog/opengraph-image",
    "/en/resume/opengraph-image",
    "/en/blog/a/opengraph-image",
  ]) {
    expect(
      readerHref(path, { perspective: "drafts", path: "/preview/ja" })
    ).toBe(path);
  }
});
