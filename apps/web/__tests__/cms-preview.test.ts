import { cachedSanity, isDraftMode, withSanity } from "@repo/cms/live";
import { createPreviewSession, previewCookie } from "@repo/cms/preview-session";
import { createContext } from "astro/middleware";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GET as disable } from "../src/pages/api/draft-mode/disable";
import { GET as enable } from "../src/pages/api/draft-mode/enable";

const { fetch, previewFetch, secretFetch } = vi.hoisted(() => ({
  fetch: vi.fn(),
  previewFetch: vi.fn(),
  secretFetch: vi.fn(),
}));

// Exercise Sanity's real URL and secret validation with a local dataset response.
vi.mock("@repo/cms/client", () => ({
  client: {
    fetch,
    withConfig: (options: { token: string }) => ({
      config: () => options,
      fetch: previewFetch,
      withConfig: () => ({ fetch: secretFetch }),
    }),
  },
}));

const token = "example-viewer-token-for-sanity-preview-tests";
const query = "*[_type == 'page']";
const published = { perspective: "published", stega: false } as const;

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
  vi.resetAllMocks();
  vi.stubEnv("SANITY_API_READ_TOKEN", token);
  vi.stubEnv("SANITY_WEBHOOK_SECRET", undefined);
  secretFetch.mockResolvedValue({
    private: {
      _id: "secret",
      _updatedAt: "2026-01-01T00:00:00.000Z",
      secret: "studio-secret",
      studioUrl: "https://example.org/studio",
    },
  });
  fetch.mockResolvedValue([]);
  previewFetch.mockResolvedValue([]);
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
  expect(fetch).toHaveBeenCalledWith(query, {}, { ...published, useCdn: true });
  expect(previewFetch).not.toHaveBeenCalled();
});

test("published cache misses read the origin when webhook invalidation is enabled", async () => {
  vi.stubEnv("SANITY_WEBHOOK_SECRET", "test-publish-secret");
  await withSanity(context().cookies, async () => {
    await cachedSanity({ query });
    return new Response();
  });
  expect(fetch).toHaveBeenCalledWith(
    query,
    {},
    { ...published, useCdn: false }
  );
  expect(previewFetch).not.toHaveBeenCalled();
});

test("preview fails closed on missing token, invalid secret or validation error", async () => {
  const ctx = context();
  secretFetch.mockResolvedValueOnce({ private: null });
  const invalid = await enable(ctx);
  expect(invalid.status).toBe(401);
  assertPrivate(invalid);
  secretFetch.mockRejectedValueOnce(new Error(token));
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
    expect(previewFetch).toHaveBeenCalledWith(
      query,
      {},
      { perspective, stega: true, useCdn: false }
    );
    expect(previewFetch).toHaveBeenCalledWith(
      query,
      {},
      { ...published, useCdn: false }
    );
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
  await Promise.all([
    withSanity(draft.cookies, check),
    withSanity(context().cookies, check),
  ]);
  expect(fetch).toHaveBeenCalledOnce();
  expect(previewFetch).toHaveBeenCalledTimes(2);
});

test("a failed shared read makes only the degraded response private", async () => {
  const cookies = context().cookies;
  fetch.mockRejectedValueOnce(new Error("unavailable"));
  const render = async () => {
    const results = await Promise.allSettled([
      cachedSanity({ query }),
      cachedSanity({ query }),
    ]);
    return new Response(results[0].status);
  };
  const failed = await withSanity(cookies, render);
  expect(await failed.text()).toBe("rejected");
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(failed.headers.get("Cache-Control")).toBe("private, no-store");
  const recovered = await withSanity(cookies, render);
  expect(await recovered.text()).toBe("fulfilled");
  expect(recovered.headers.has("Cache-Control")).toBe(false);
});
