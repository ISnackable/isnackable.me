import type { APIContext } from "astro";
import { beforeEach, expect, test, vi } from "vitest";
import { onRequest } from "../src/middleware";

const secure = vi.hoisted(() => vi.fn());
vi.mock("@/lib/secure", () => ({ secure }));
vi.mock("astro:middleware", () => ({ defineMiddleware: (fn: unknown) => fn }));
beforeEach(() => secure.mockReset().mockResolvedValue(undefined));

async function visit(path: string, init: RequestInit = {}, locale?: string) {
  const url = new URL(path, "https://example.com");
  const request = new Request(url, init);
  const context = {
    preferredLocale:
      init.headers && new Headers(init.headers).get("Accept-Language"),
    url,
    request,
    params: {},
    locals: {},
    originPathname: url.pathname,
    cookies: {
      get: (key: string) =>
        key === "locale" && locale ? { value: locale } : undefined,
      set: vi.fn(),
    },
    redirect: (target: string, status: number) =>
      new Response(null, { status, headers: { Location: target } }),
  } as unknown as APIContext;
  const response = await onRequest(
    context,
    async () => new Response("allowed")
  );
  return { response, request, context };
}

test.each(["/studio", "/api/draft-mode/enable", "/_server-islands/graph"])(
  "bypasses routing on %s",
  async (path) => {
    expect((await visit(path)).response?.status).toBe(200);
    expect(secure).not.toHaveBeenCalled();
  }
);

test.each(["/en", "/en/blog/test", "/ja/projects"])(
  "protects %s and allows public crawlers",
  async (path) => {
    const { response, request, context } = await visit(path);
    expect(secure).toHaveBeenCalledWith(
      expect.arrayContaining([
        "CATEGORY:SEARCH_ENGINE",
        "CATEGORY:PREVIEW",
        "SLACK_CRAWLER",
        "ARCHIVEORG_ARCHIVER",
      ]),
      request
    );
    expect(response?.headers.get("x-content-type-options")).toBe("nosniff");
    expect(context.locals.locale).toBe(path.slice(1, 3));
  }
);

test.each([
  "/en/opengraph-image",
  "/zh/blog/test/opengraph-image",
  "/ja/projects/opengraph-image",
])("only exempts reads on %s from bot checks", async (path) => {
  await visit(path);
  expect(secure).toHaveBeenCalledWith(null, expect.any(Request));
  await visit(path, { method: "POST" });
  expect(secure).toHaveBeenLastCalledWith(
    expect.arrayContaining(["CATEGORY:PREVIEW"]),
    expect.any(Request)
  );
});

test.each([
  ["/", "ja-JP", undefined, "/ja"],
  ["/blog?q=test", "en-US", "zh", "/zh/blog?q=test"],
  ["/files/a%20b", "*", "unknown", "/en/files/a%20b"],
  ["/projects", "zh-TW", undefined, "/zh/projects"],
  ["/ja/blog/?page=2", "en", undefined, "https://example.com/ja/blog?page=2"],
])(
  "canonicalizes %s preserving search parameters",
  async (path, language, cookie, location) => {
    const { response } = await visit(
      path,
      { headers: { "accept-language": language } },
      cookie
    );
    expect(response?.headers.get("location")).toBe(location);
    expect(response?.headers.get("x-content-type-options")).toBe("nosniff");
  }
);

test("denies a blocked request before any redirect", async () => {
  secure.mockResolvedValue(
    Response.json(
      { error: "denied" },
      { status: 403, headers: { "Cache-Control": "private, no-store" } }
    )
  );
  const { response } = await visit("/");
  expect(response?.status).toBe(403);
  expect(response?.headers.get("cache-control")).toBe("private, no-store");
  expect(response?.headers.has("location")).toBe(false);
});
