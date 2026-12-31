import { defaultLocale, locales } from "@repo/internationalization/locales";
import { createContext } from "astro/middleware";
import { expect, test } from "vitest";
import { onRequest } from "@/middleware";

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
    async () =>
      new Response("page", { headers: { "Content-Type": "text/html" } })
  );
  return { response, context };
}

test.each([
  "/studio",
  "/preview/enable",
  "/preview/disable",
  "/preview/perspective",
  "/_server-islands/graph",
  "/robots.txt",
  "/sitemap.xml",
  "/api/sanity/revalidate",
])("bypasses locale routing on %s", async (path) => {
  const { response, context } = await visit(path);
  expect(response?.status).toBe(200);
  expect(context.locals.locale).toBeUndefined();
});

test("unmatched API paths get the dictionary required by the 404 page", async () => {
  const { context } = await visit("/api/unknown", {}, "/404");
  expect(context.locals.dictionary.web.errors.notFoundTitle).toBeTruthy();
});

test.each([
  ["/files/opengraph-image", "/[locale]/opengraph-image", 307, undefined],
  ["/en/files/opengraph-image", "/[locale]/files/[...path]", 200, "en"],
  [
    "/files-static/opengraph-image",
    "/files-static/opengraph-image",
    200,
    undefined,
  ],
] as const)(
  "keeps Files headers on %s",
  async (path, pattern, status, locale) => {
    const { response, context } = await visit(path, {}, pattern);
    expect(response?.status).toBe(status);
    expect(response?.headers.get("Content-Security-Policy")).toContain(
      "frame-src 'none'"
    );
    expect(response?.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(context.cookies.get("locale")?.value).toBe(locale);
  }
);

test.each(["/api/files/browse", "/api/files/content", "/api/files/thumbnail"])(
  "%s receives Files API headers without setting a locale",
  async (path) => {
    const { response, context } = await visit(path);
    expect(response?.headers.get("Content-Security-Policy")).toBe(
      "default-src 'none'; sandbox;"
    );
    expect(response?.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(context.cookies.get("locale")).toBeUndefined();
  }
);

test.each([
  "/en/blog/files",
  "/ja/files-news",
  "/api/fileshare",
  "/files-static-news",
])("does not apply the Files policy to a similar path %s", async (path) => {
  const { response } = await visit(path);
  expect(response?.headers.has("Content-Security-Policy")).toBe(false);
  expect(response?.headers.has("X-Robots-Tag")).toBe(false);
});

test.each([
  ["/en", "/[locale]"],
  ["/en/blog/test", "/[locale]/blog/[slug]"],
  ["/ja/projects", "/[locale]/projects"],
])("sets reader headers and locale on %s", async (path, pattern) => {
  const { response, context } = await visit(path, {}, pattern);
  expect(response?.headers.get("x-content-type-options")).toBe("nosniff");
  expect(
    response?.headers.get("Content-Security-Policy-Report-Only")
  ).toContain("default-src 'self'");
  expect(context.locals.locale).toBe(path.slice(1, 3));
});

test.each([
  ["/", "ja-JP", undefined, "/ja"],
  ["/blog?q=test", "en-US", "zh", "/zh/blog?q=test"],
  ["/files/a%20b", "*", "unknown", "/en/files/a%20b"],
  ["/files/100%25.pdf", "ja", undefined, "/ja/files/100%25.pdf"],
  [
    "/legal/privacy?from=footer",
    "zh",
    undefined,
    "/zh/legal/privacy?from=footer",
  ],
  ["/resume", "en", undefined, "/en/resume"],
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
