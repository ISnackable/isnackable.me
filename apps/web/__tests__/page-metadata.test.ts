import en from "@repo/internationalization/messages/en.json";
import { beforeEach, expect, test, vi } from "vitest";
import { createWebMetadata } from "../src/lib/metadata";

const { getPage, getPost, getProject, getLegal, getSettings } = vi.hoisted(
  () => ({
    getPage: vi.fn(),
    getPost: vi.fn(),
    getProject: vi.fn(),
    getLegal: vi.fn(),
    getSettings: vi.fn(),
  })
);
vi.mock("@repo/cms", () => ({
  pages: { get: getPage },
  blog: { getPost },
  projects: { getPost: getProject },
  legal: { getPost: getLegal },
  settings: { get: getSettings },
}));
vi.mock("@repo/cms/client", () => ({
  client: { config: () => ({ projectId: "example", dataset: "production" }) },
}));
vi.mock("@repo/internationalization/dictionaries", () => ({
  getPortfolioDictionary: async () => en,
}));
vi.mock("@/lib/site-url", () => ({ siteUrl: new URL("https://example.com") }));

beforeEach(() => {
  vi.clearAllMocks();
  getSettings.mockResolvedValue({
    title: "Example site",
    description: "Default site description",
  });
});

test.each(["blog", "projects"] as const)(
  "%s descriptions inherit Site Settings when their own fields are empty",
  async (kind) => {
    getPage.mockResolvedValue({
      title: "Page heading",
      description: "",
      seo: { title: "Page heading", description: "", noIndex: false },
    });
    const inherited = await createWebMetadata({ kind }, "en");
    expect(inherited?.description).toBe("Default site description");
    expect(inherited?.image).toBe(
      `https://example.com/en/${kind}/opengraph-image`
    );
    getPage.mockResolvedValue({
      title: "Page heading",
      description: "Visible introduction",
      seo: {
        title: "Page heading",
        description: "SEO description",
        noIndex: true,
      },
    });
    const authored = await createWebMetadata({ kind }, "en");
    expect(authored?.description).toBe("SEO description");
    expect(authored?.noIndex).toBe(true);
  }
);

test.each([
  ["post", getPost],
  ["project", getProject],
  ["legal", getLegal],
] as const)(
  "%s metadata respects search visibility without changing document availability",
  async (kind, fetchDocument) => {
    const route = { kind, slug: "entry" };
    const document = {
      title: "Document title",
      seo: {
        title: "SEO title",
        description: "SEO description",
        noIndex: true,
      },
      translations: [],
    };
    const response = (value: typeof document) =>
      kind === "legal"
        ? { locale: "en", slug: route.slug, document: value }
        : value;
    fetchDocument.mockResolvedValue(response(document));
    expect((await createWebMetadata(route, "en"))?.noIndex).toBe(true);
    fetchDocument.mockResolvedValue(
      response({ ...document, seo: { ...document.seo, noIndex: false } })
    );
    expect((await createWebMetadata(route, "en"))?.noIndex).toBe(false);
    fetchDocument.mockResolvedValue(null);
    expect(await createWebMetadata(route, "en")).toBeNull();
  }
);

test("post metadata declares the canonical URL and actual translations using published content", async () => {
  getPost.mockResolvedValue({
    title: "Article",
    date: "2026-11-01T00:00:00Z",
    translations: [{ _type: "post", language: "ja", slug: "日本語" }],
  });

  const metadata = await createWebMetadata(
    { kind: "post", slug: "first post" },
    "en"
  );
  expect(metadata).toMatchObject({
    canonical: "https://example.com/en/blog/first%20post",
    languages: {
      en: "/en/blog/first%20post",
      ja: "/ja/blog/%E6%97%A5%E6%9C%AC%E8%AA%9E",
      "x-default": "/en/blog/first%20post",
    },
    type: "article",
    locale: "en_US",
    alternateLocales: ["ja_JP"],
    publishedTime: "2026-11-01T00:00:00Z",
    image: "https://example.com/en/blog/first%20post/opengraph-image",
  });
  expect(getPost).toHaveBeenCalledWith("first post", "en", {
    perspective: "published",
    stega: false,
  });
});

test("legacy legal URLs use the resolved document's canonical URL and alternates", async () => {
  getLegal.mockResolvedValue({
    locale: "ja",
    slug: "oshirase",
    document: { title: "お知らせ", translations: [] },
  });
  const metadata = await createWebMetadata(
    { kind: "legal", slug: "old-notice" },
    "ja"
  );
  expect(metadata).toMatchObject({
    canonical: "https://example.com/ja/legal/oshirase",
    languages: { ja: "/ja/legal/oshirase" },
  });
});

test("the homepage upload stays on the homepage and page uploads stay on their own cards", async () => {
  const defaultUrl = "https://cdn.sanity.io/images/example/default.png";
  const pageUrl = "https://cdn.sanity.io/images/example/custom.png";
  getSettings.mockResolvedValue({
    title: "Example site",
    ogImage: { asset: { url: defaultUrl }, alt: "Homepage artwork" },
  });
  getPage.mockResolvedValue(null);
  const legal = { locale: "en", slug: "privacy" };
  getLegal.mockResolvedValue({ ...legal, document: { title: "Privacy" } });

  const route = { kind: "legal", slug: "privacy" } as const;
  const homepage = await createWebMetadata({ kind: "home" }, "en");
  expect(homepage).toMatchObject({
    image: defaultUrl,
    imageAlt: "Homepage artwork",
  });
  const generated = await createWebMetadata(route, "en");
  expect(generated).toMatchObject({
    image: "https://example.com/en/legal/privacy/opengraph-image",
    imageAlt: "Privacy",
  });
  getLegal.mockResolvedValue({
    ...legal,
    document: {
      title: "Privacy",
      seo: { image: { asset: { url: pageUrl }, alt: "Custom artwork" } },
    },
  });
  const own = await createWebMetadata(route, "en");
  expect(own).toMatchObject({ image: pageUrl, imageAlt: "Custom artwork" });
});
