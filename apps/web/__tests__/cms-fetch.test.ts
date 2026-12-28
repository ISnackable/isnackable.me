import { POST_QUERY } from "@repo/cms/queries/blog";
import { SETTINGS_QUERY } from "@repo/cms/queries/settings";
import { PAGE_CARD_QUERY } from "@repo/cms/queries/social";
import { sanityClient } from "@repo/cms/server/client";
import { getSyncTags, sanityFetch, withSanity } from "@repo/cms/server/fetch";
import type { PreviewPerspective } from "@repo/cms/server/preview-session";
import { stegaClean } from "@sanity/client/stega";
import { beforeEach, expect, test } from "vitest";

const token = "example-viewer-token-for-sanity-preview-tests";
const query = SETTINGS_QUERY;
const options = { operation: "sanity.settings" };
const requests: Request[] = [];
let failNext: boolean;
let syncTags: unknown;

// Exercise the SDK's CDN selection, stega, and serialization against a local transport.
sanityClient.config({
  stega: { studioUrl: "/studio" },
  resolveFetch: () => async (input, init) => {
    const request = new Request(input, init);
    requests.push(request);
    const params = new URL(request.url).searchParams;
    const groq =
      request.method === "POST"
        ? (await request.json()).query
        : params.get("query");
    if (groq === POST_QUERY) {
      return Response.json({
        result: {
          title: "A page",
          content: [
            {
              tone: "note",
              area: "security",
              attributes: { uid: "my-link" },
            },
          ],
          tags: ["article"],
          slug: "article",
        },
        resultSourceMap: {
          documents: [{ _id: "article", _type: "post" }],
          paths: ["$"],
          mappings: {
            $: {
              type: "value",
              source: { type: "documentValue", document: 0, path: 0 },
            },
          },
        },
      });
    }
    if (failNext) {
      failNext = false;
      return Response.json({ error: "unavailable" }, { status: 400 });
    }
    const locale = JSON.parse(params.get("$locale") ?? "null");
    const tags = locale ? ["s1:shared", `s1:${locale}`] : syncTags;
    return Response.json({
      result: locale ?? "content",
      syncTags: request.headers.has("Authorization") ? ["s1:draft"] : tags,
    });
  },
});

beforeEach(() => {
  requests.length = 0;
  failNext = false;
  syncTags = ["s1:public"];
});

test("public reads use the API CDN with fresh published content and no credentials", async () => {
  await withSanity(undefined, async () => {
    await sanityFetch(query, options);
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

test("the preview SDK encodes editable text while leaving navigation and module controls intact", async () => {
  await withSanity({ token, perspective: "drafts" }, async () => {
    const result = await sanityFetch(POST_QUERY, { operation: "sanity.post" });
    expect(result?.title).not.toBe("A page");
    expect(stegaClean(result?.title)).toBe("A page");
    expect(result?.content).toEqual([
      { tone: "note", area: "security", attributes: { uid: "my-link" } },
    ]);
    expect(result?.tags).toEqual(["article"]);
    expect(result?.slug).toBe("article");
    return new Response();
  });
});

test("each concurrent render gives the page and edge the same dependencies", async () => {
  async function render(locale: string) {
    const collected: string[][] = [];
    await withSanity(
      undefined,
      async () => {
        const data = await sanityFetch(PAGE_CARD_QUERY, {
          ...options,
          params: { locale },
        });
        expect(data).toBe(locale);
        await sanityFetch(query, {
          ...options,
          params: { locale: "site/+" },
        });
        expect(getSyncTags()).toEqual([
          "s1:shared",
          `s1:${locale}`,
          "s1:site/+",
        ]);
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
  expect(getSyncTags()).toEqual([]);
});

test.for([undefined, [], ["s1:valid", "astro-path:/en"], ["s1:a,b"], "s1:tag"])(
  "one query with incomplete tags (case %#) prevents caching the whole render",
  async (incomplete) => {
    syncTags = incomplete;
    const collected: string[][] = [];
    const response = await withSanity(
      undefined,
      async () => {
        const data = await sanityFetch(query, options);
        await sanityFetch(PAGE_CARD_QUERY, {
          ...options,
          params: { locale: "en" },
        });
        expect(getSyncTags()).toEqual([]);
        return new Response(String(data));
      },
      (_, tags) => collected.push(tags)
    );
    expect(await response.text()).toBe("content");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(collected).toEqual([]);
  }
);

test.for([
  "drafts",
  "published",
  ["release-a", "drafts"],
] satisfies PreviewPerspective[])(
  "a %s preview keeps SEO published and isolates concurrent public reads",
  async (perspective) => {
    const check = async () => {
      await Promise.all([
        sanityFetch(query, options),
        sanityFetch(query, options),
        sanityFetch(query, { ...options, perspective: "published" }),
      ]);
      return Response.json(getSyncTags());
    };
    const collected: string[][] = [];
    const collect = (_: Response, tags: string[]) => collected.push(tags);
    const [preview] = await Promise.all([
      withSanity({ token, perspective }, check, collect),
      withSanity(undefined, check, collect),
    ]);
    expect(await preview.json()).toEqual([]);
    expect(collected).toEqual([["s1:public"]]);
    expect(requests).toHaveLength(3);
    const authenticated = requests.filter((r) =>
      r.headers.has("Authorization")
    );
    expect(authenticated).toHaveLength(2);
    for (const read of authenticated) {
      expect(new URL(read.url).hostname).toBe("example.api.sanity.io");
      expect(read.headers.get("authorization")).toBe(`Bearer ${token}`);
    }
    const [page, seo] = authenticated.map(
      (read) => new URL(read.url).searchParams
    );
    expect(page.get("perspective")).toBe(String(perspective));
    expect(page.get("resultSourceMap")).toBe("withKeyArraySelector");
    expect(seo.get("perspective")).toBe("published");
    expect(seo.has("resultSourceMap")).toBe(false);
  }
);

test("a failed shared read makes only the degraded response private", async () => {
  failNext = true;
  const render = async () => {
    const results = await Promise.allSettled([
      sanityFetch(query, options),
      sanityFetch(query, options),
    ]);
    return new Response(results[0].status);
  };
  const failed = await withSanity(undefined, render);
  expect(await failed.text()).toBe("rejected");
  expect(requests).toHaveLength(1);
  expect(failed.headers.get("Cache-Control")).toBe("private, no-store");
  const recovered = await withSanity(undefined, render);
  expect(await recovered.text()).toBe("fulfilled");
  expect(recovered.headers.has("Cache-Control")).toBe(false);
});
