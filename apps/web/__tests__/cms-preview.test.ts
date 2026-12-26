import { client } from "@repo/cms/client";
import { cachedSanity, isDraftMode, withSanity } from "@repo/cms/live";
import { createPreviewSession, previewCookie } from "@repo/cms/preview-session";
import { createContext } from "astro/middleware";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GET as disable } from "../src/pages/api/draft-mode/disable";
import { GET as enable } from "../src/pages/api/draft-mode/enable";

const token = "example-viewer-token-for-sanity-preview-tests";
const query = "*[_type == 'page']";
const published = { perspective: "published", stega: false } as const;
const requests: Request[] = [];
const secret = {
  _id: "secret",
  _updatedAt: "2026-01-01T00:00:00.000Z",
  secret: "studio-secret",
  studioUrl: "https://example.org/studio",
};
let privateSecret: typeof secret | null;
let failNext: boolean;
let syncTags: unknown;

// Use the real Sanity client, including CDN selection, auth and query serialization.
client.config({
  stega: { studioUrl: "/studio" },
  resolveFetch: () => (input, init) => {
    const request = new Request(input, init);
    requests.push(request);
    const params = new URL(request.url).searchParams;
    if (failNext) {
      failNext = false;
      return Promise.resolve(
        Response.json({ error: "unavailable" }, { status: 400 })
      );
    }
    if (params.has("$secret")) {
      return Promise.resolve(
        Response.json({ result: { private: privateSecret } })
      );
    }
    const locale = JSON.parse(params.get("$locale") ?? "null");
    const preview = request.headers.has("Authorization");
    const tags = locale ? ["s1:shared", `s1:${locale}`] : syncTags;
    return Promise.resolve(
      Response.json({
        result: locale ?? "content",
        syncTags: preview ? ["s1:draft"] : tags,
      })
    );
  },
});

function context(path = "/ja/blog", perspective = "drafts") {
  const url = new URL("https://example.org/api/draft-mode/enable");
  url.searchParams.set("sanity-preview-secret", "studio-secret");
  url.searchParams.set("sanity-preview-pathname", path);
  url.searchParams.set("sanity-preview-perspective", perspective);
  return createContext({ request: new Request(url), defaultLocale: "en" });
}

function assertPrivate(response: Response) {
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
}

beforeEach(() => {
  vi.stubEnv("SANITY_API_READ_TOKEN", token);
  requests.length = 0;
  privateSecret = secret;
  failNext = false;
  syncTags = ["s1:public"];
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

test("public requests ignore invalid sessions and cannot enable stega", async () => {
  const { cookies } = context();
  cookies.set(previewCookie, "invalid");
  await withSanity(cookies, async () => {
    expect(isDraftMode()).toBe(false);
    await cachedSanity({ query, stega: true });
    return new Response();
  });
  expect(requests).toHaveLength(1);
  const url = new URL(requests[0].url);
  expect(url.hostname).toBe("example.apicdn.sanity.io");
  expect(url.searchParams.get("cacheMode")).toBe("noStale");
  expect(url.searchParams.get("returnQuery")).toBe("false");
  expect(url.searchParams.get("perspective")).toBe("published");
  expect(url.searchParams.has("resultSourceMap")).toBe(false);
  expect(requests[0].headers.has("Authorization")).toBe(false);
});

test("each concurrent render retains only its own deduplicated dependencies", async () => {
  async function render(locale: string) {
    const collected: string[][] = [];
    await withSanity(
      context().cookies,
      async () => {
        const { data } = await cachedSanity({ query, params: { locale } });
        expect(data).toBe(locale);
        await cachedSanity({ query: "settings", params: { locale: "site/+" } });
        return new Response();
      },
      (_, tags) => collected.push(tags)
    );
    return collected;
  }
  expect(await Promise.all([render("en"), render("ja")])).toEqual([
    [["s1:shared", "s1:en", "s1:site/+"]],
    [["s1:shared", "s1:ja", "s1:site/+"]],
  ]);
});

test.for([undefined, [], ["s1:valid", "astro-path:/en"], ["s1:a,b"], "s1:tag"])(
  "one query with incomplete tags (case %#) prevents caching the whole render",
  async (incomplete) => {
    syncTags = incomplete;
    const collected: string[][] = [];
    const response = await withSanity(
      context().cookies,
      async () => {
        const { data } = await cachedSanity({ query });
        await cachedSanity({ query: "settings", params: { locale: "en" } });
        return new Response(String(data));
      },
      (_, tags) => collected.push(tags)
    );
    expect(await response.text()).toBe("content");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(collected).toEqual([]);
  }
);

test("preview fails closed on missing token, invalid secret or validation error", async () => {
  const ctx = context();
  privateSecret = null;
  const invalid = await enable(ctx);
  expect(invalid.status).toBe(401);
  assertPrivate(invalid);
  failNext = true;
  const unavailable = await enable(ctx);
  expect(unavailable.status).toBe(503);
  expect(await unavailable.text()).not.toContain(token);
  vi.stubEnv("SANITY_API_READ_TOKEN", "");
  expect((await enable(ctx)).status).toBe(503);
  expect(ctx.cookies.has(previewCookie)).toBe(false);
});

test.each([
  ["//other.example/blog", "drafts"],
  ["https://other.example/blog", "published"],
  ["/ja/blog", "raw"],
  ["/ja/blog", "release-a,drafts"],
])(
  "rejects unsupported preview target %s with perspective %s",
  async (path, perspective) => {
    const ctx = context(path, perspective);
    const response = await enable(ctx);
    expect(response.status).toBe(400);
    assertPrivate(response);
    expect(ctx.cookies.has(previewCookie)).toBe(false);
  }
);

test.each(["drafts", "published"])(
  "Presentation signs a private %s session and strips preview parameters on redirect",
  async (perspective) => {
    const ctx = context(
      "/ja/blog?tag=astro&sanity-preview-secret=private#section",
      perspective
    );
    const redirect = await enable(ctx);
    expect(redirect.status).toBe(303);
    assertPrivate(redirect);
    expect(redirect.headers.get("Location")).toBe(
      "https://example.org/ja/blog?tag=astro#section"
    );
    const cookie = Array.from(ctx.cookies.headers()).join();
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Max-Age=14400");
    expect(cookie).toContain("Secure");
    expect(cookie).not.toContain(token);
    expect(cookie).not.toContain("studio-secret");

    const preview = await withSanity(ctx.cookies, async () => {
      expect(isDraftMode()).toBe(true);
      await cachedSanity({ query });
      await cachedSanity({ query, ...published });
      return new Response();
    });
    assertPrivate(preview);
    const reads = requests.slice(1);
    expect(reads).toHaveLength(2);
    for (const read of reads) {
      expect(new URL(read.url).hostname).toBe("example.api.sanity.io");
      expect(read.headers.get("authorization")).toBe(`Bearer ${token}`);
    }
    const [page, seo] = reads.map((read) => new URL(read.url).searchParams);
    expect(page.get("perspective")).toBe(perspective);
    expect(page.get("resultSourceMap")).toBe("withKeyArraySelector");
    expect(seo.get("perspective")).toBe("published");
    expect(seo.has("resultSourceMap")).toBe(false);
    expect(isDraftMode()).toBe(false);
    const exit = await disable(ctx);
    expect(exit.status).toBe(303);
    assertPrivate(exit);
    expect(ctx.cookies.get(previewCookie)?.value).toBeFalsy();
  }
);

test("expired sessions or rotated tokens prevent reads of draft content", async () => {
  const { cookies } = context();
  vi.useFakeTimers();
  cookies.set(previewCookie, await createPreviewSession(token, "drafts"));
  const check = () => {
    expect(isDraftMode()).toBe(false);
    return Promise.resolve(new Response());
  };
  vi.stubEnv("SANITY_API_READ_TOKEN", "other-token");
  await withSanity(cookies, check);
  vi.stubEnv("SANITY_API_READ_TOKEN", token);
  vi.advanceTimersByTime(5 * 60 * 60 * 1000);
  await withSanity(cookies, check);
});

test("concurrent requests only deduplicate queries in their own perspective", async () => {
  const draft = context();
  draft.cookies.set(previewCookie, await createPreviewSession(token, "drafts"));
  const check = async () => {
    await Promise.all([
      cachedSanity({ query }),
      cachedSanity({ query }),
      cachedSanity({ query, perspective: "published" }),
    ]);
    return new Response();
  };
  const collected: string[][] = [];
  const collect = (_: Response, tags: string[]) => collected.push(tags);
  await Promise.all([
    withSanity(draft.cookies, check, collect),
    withSanity(context().cookies, check, collect),
  ]);
  expect(collected).toEqual([["s1:public"]]);
  expect(requests).toHaveLength(3);
  expect(requests.filter((r) => r.headers.has("Authorization"))).toHaveLength(
    2
  );
});

test("a failed shared read makes only the degraded response private", async () => {
  const cookies = context().cookies;
  failNext = true;
  const render = async () => {
    const results = await Promise.allSettled([
      cachedSanity({ query }),
      cachedSanity({ query }),
    ]);
    return new Response(results[0].status);
  };
  const failed = await withSanity(cookies, render);
  expect(await failed.text()).toBe("rejected");
  expect(requests).toHaveLength(1);
  expect(failed.headers.get("Cache-Control")).toBe("private, no-store");
  const recovered = await withSanity(cookies, render);
  expect(await recovered.text()).toBe("fulfilled");
  expect(recovered.headers.has("Cache-Control")).toBe(false);
});
