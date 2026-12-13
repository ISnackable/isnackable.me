import {
  cachedSanity,
  getDynamicFetchOptions,
  isDraftMode,
  withSanity,
} from "@repo/cms/live";
import { createPreviewSession, previewCookie } from "@repo/cms/preview-session";
import { perspectiveCookieName } from "@sanity/preview-url-secret/constants";
import { createContext } from "astro/middleware";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GET as disable } from "../src/pages/api/draft-mode/disable";
import { GET as enable } from "../src/pages/api/draft-mode/enable";

const { fetch, validatePreviewUrl } = vi.hoisted(() => ({
  fetch: vi.fn(),
  validatePreviewUrl: vi.fn(),
}));

vi.mock("@repo/cms/client", () => ({ client: { fetch } }));
vi.mock("@sanity/preview-url-secret", () => ({ validatePreviewUrl }));

const token = "example-viewer-token-for-sanity-preview-tests";
const published = { perspective: "published", stega: false } as const;

function context() {
  return createContext({
    request: new Request("https://example.org/api/draft-mode/enable"),
    defaultLocale: "en",
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("SANITY_API_READ_TOKEN", token);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

test("public queries cannot opt into draft reads via options or cookies", async () => {
  const { cookies } = context();
  cookies.set(perspectiveCookieName, "drafts");
  cookies.set(previewCookie, "invalid");
  await withSanity(cookies, () => {
    expect(isDraftMode()).toBe(false);
    expect(getDynamicFetchOptions({ perspective: "drafts" })).toEqual(
      published
    );
    return Promise.resolve(new Response());
  });
});

test("enabling preview requires a read token and a validated same-origin redirect", async () => {
  const ctx = context();
  validatePreviewUrl.mockResolvedValueOnce({ isValid: false });
  expect((await enable(ctx)).status).toBe(401);
  validatePreviewUrl.mockResolvedValueOnce({
    isValid: true,
    redirectTo: "//other.example/blog",
  });
  expect((await enable(ctx)).status).toBe(400);
  vi.stubEnv("SANITY_API_READ_TOKEN", "");
  expect((await enable(ctx)).status).toBe(503);
  expect(ctx.cookies.has(previewCookie)).toBe(false);
});

test("authenticated Presentation previews honor release, variant and stega settings, then clear on exit", async () => {
  const ctx = context();
  validatePreviewUrl.mockResolvedValueOnce({
    isValid: true,
    redirectTo: "/ja/blog",
    studioPreviewPerspective: "release-a,drafts",
    studioPreviewVariant: "variant-a",
  });
  const redirect = await enable(ctx);
  expect(redirect.status).toBe(303);
  expect(redirect.headers.get("Location")).toBe("https://example.org/ja/blog");
  expect(ctx.cookies.get(previewCookie)?.value).not.toContain(token);

  const preview = await withSanity(ctx.cookies, () => {
    expect(isDraftMode()).toBe(true);
    expect(getDynamicFetchOptions()).toEqual({
      perspective: ["release-a", "drafts"],
      variant: "variant-a",
      stega: true,
    });
    expect(getDynamicFetchOptions({ stega: false }).stega).toBe(false);
    expect(getDynamicFetchOptions(published)).toEqual(published);
    return Promise.resolve(new Response());
  });
  expect(preview.headers.get("Cache-Control")).toContain("no-store");
  expect(preview.headers.get("X-Robots-Tag")).toContain("noindex");
  expect(isDraftMode()).toBe(false);
  expect((await disable(ctx)).status).toBe(303);
  expect(ctx.cookies.get(previewCookie)?.value).toBeFalsy();
});

test("expired sessions or rotated tokens prevent reads of draft content", async () => {
  const { cookies } = context();
  vi.useFakeTimers();
  cookies.set(previewCookie, await createPreviewSession(token));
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
  draft.cookies.set(previewCookie, await createPreviewSession(token));
  const query = "*[_type == 'page']";
  const check = async () => {
    await Promise.all([
      cachedSanity({ query }),
      cachedSanity({ query }),
      cachedSanity({ query, perspective: "published" }),
    ]);
    return new Response();
  };
  fetch.mockResolvedValue([]);
  await Promise.all([
    withSanity(draft.cookies, check),
    withSanity(context().cookies, check),
  ]);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(fetch).toHaveBeenCalledWith(
    query,
    {},
    {
      ...published,
      useCdn: true,
    }
  );
  expect(fetch).toHaveBeenCalledWith(
    query,
    {},
    {
      perspective: "drafts",
      variant: undefined,
      stega: true,
      useCdn: false,
    }
  );
});
