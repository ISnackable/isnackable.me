import { defaultLocale, locales } from "@repo/internationalization/locales";
import { filesApiBots, linkPreviewBots } from "@repo/security/bots";
import { createContext } from "astro/middleware";
import { beforeEach, expect, test, vi } from "vitest";
import { onRequest } from "../src/middleware";

const protectRequest = vi.hoisted(() => vi.fn());
vi.mock("@/server/protection", () => ({ protectRequest }));
beforeEach(() => protectRequest.mockReset().mockResolvedValue(undefined));

async function visit(
  path: string,
  init: RequestInit = {},
  routePattern?: string
) {
  const request = new Request(new URL(path, "https://example.com"), init);
  const context = createContext({
    defaultLocale,
    request,
    userDefinedLocales: [...locales, "en-US", "ja-JP", "zh-TW"],
  });
  context.url.pathname = decodeURI(context.url.pathname);
  context.routePattern = routePattern ?? context.url.pathname;
  const response = await onRequest(
    context,
    async () => new Response("allowed")
  );
  return { response, request, context };
}

test.each([
  "/studio",
  "/preview/enable",
  "/preview/disable",
  "/preview/perspective",
  "/_server-islands/graph",
  "/robots.txt",
  "/sitemap.xml",
])("bypasses locale routing and bot checks on %s", async (path) => {
  expect((await visit(path)).response?.status).toBe(200);
  expect(protectRequest).not.toHaveBeenCalled();
});

test("unmatched API paths get the dictionary required by the 404 page", async () => {
  const { context } = await visit("/api/unknown", {}, "/404");
  expect(context.locals.dictionary.web.errors.notFoundTitle).toBeTruthy();
});

test.each([
  ["/files/opengraph-image", "/[locale]/opengraph-image"],
  ["/en/files/opengraph-image", "/[locale]/files/[...path]"],
])("keeps the Files bot policy on %s", async (path, pattern) => {
  const { request } = await visit(path, {}, pattern);
  expect(protectRequest).toHaveBeenCalledWith(
    expect.objectContaining({ kind: "files", bots: linkPreviewBots }),
    request
  );
});

test.each(["/api/files/browse", "/api/files/content", "/api/files/thumbnail"])(
  "%s receives Files API protection without setting a locale",
  async (path) => {
    const { request, response, context } = await visit(path);
    expect(protectRequest).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "files-api", bots: filesApiBots }),
      request
    );
    expect(response?.headers.get("Content-Security-Policy")).toBe(
      "default-src 'none'; sandbox;"
    );
    expect(context.cookies.get("locale")).toBeUndefined();
  }
);

test.each(["/en/blog/files", "/ja/files-news", "/api/fileshare"])(
  "does not apply the Files policy to a similar path %s",
  async (path) => {
    const { request, response } = await visit(path);
    expect(protectRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "reader",
        bots: expect.arrayContaining(["CATEGORY:SEARCH_ENGINE"]),
      }),
      request
    );
    expect(response?.headers.has("Content-Security-Policy")).toBe(false);
  }
);

test.each(["/en", "/en/blog/test", "/ja/projects"])(
  "protects %s and allows public crawlers",
  async (path) => {
    const { response, request, context } = await visit(path);
    expect(protectRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "reader",
        bots: expect.arrayContaining([
          "CATEGORY:SEARCH_ENGINE",
          "CATEGORY:PREVIEW",
          "SLACK_CRAWLER",
          "ARCHIVEORG_ARCHIVER",
        ]),
      }),
      request
    );
    expect(response?.headers.get("x-content-type-options")).toBe("nosniff");
    expect(context.locals.locale).toBe(path.slice(1, 3));
  }
);

test.each([
  ["/en/opengraph-image", "/[locale]/opengraph-image"],
  ["/zh/blog/test/opengraph-image", "/[locale]/blog/[slug]/opengraph-image"],
  ["/ja/projects/opengraph-image", "/[locale]/projects/opengraph-image"],
  ["/files-static/opengraph-image", "/files-static/opengraph-image"],
])("only exempts reads on %s from bot checks", async (path, pattern) => {
  await visit(path, {}, pattern);
  expect(protectRequest).toHaveBeenCalledWith(
    expect.objectContaining({ bots: null }),
    expect.any(Request)
  );
  await visit(path, { method: "POST" }, pattern);
  expect(protectRequest).toHaveBeenLastCalledWith(
    expect.objectContaining({
      bots: expect.arrayContaining(["CATEGORY:PREVIEW"]),
    }),
    expect.any(Request)
  );
});

test.each([
  ["/", "ja-JP", undefined, "/ja"],
  ["/blog?q=test", "en-US", "zh", "/zh/blog?q=test"],
  ["/files/a%20b", "*", "unknown", "/en/files/a%20b"],
  ["/files/100%25.pdf", "ja", undefined, "/ja/files/100%25.pdf"],
  ["/blog/literal%252B", "ja", undefined, "/ja/blog/literal%252B"],
  ["/projects", "en-US;q=0.2, zh-TW;q=0.9", undefined, "/zh/projects"],
  ["/en/blog/50%25/", "en", undefined, "https://example.com/en/blog/50%25"],
  ["/ja/blog/?page=2", "en", undefined, "https://example.com/ja/blog?page=2"],
])(
  "canonicalizes %s preserving search parameters",
  async (path, language, cookie, location) => {
    const { response } = await visit(path, {
      headers: {
        "Accept-Language": language,
        ...(cookie && { Cookie: `locale=${cookie}` }),
      },
    });
    expect(response?.headers.get("location")).toBe(location);
    expect(response?.headers.get("x-content-type-options")).toBe("nosniff");
  }
);

test("denies a blocked request before any redirect", async () => {
  protectRequest.mockResolvedValue(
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
