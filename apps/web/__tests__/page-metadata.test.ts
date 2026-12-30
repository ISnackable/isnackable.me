import { getPost } from "@repo/cms/data/blog";
import { getLegalPage } from "@repo/cms/data/legal";
import { getProject } from "@repo/cms/data/projects";
import {
  getEntryCard,
  getPageCard,
  getResumeCard,
} from "@repo/cms/data/social";
import { sanityClient } from "@repo/cms/server/client";
import { withSanity } from "@repo/cms/server/fetch";
import { beforeEach, expect, test } from "vitest";
import { siteUrl } from "@/lib/site-url";
import { getReaderEntry } from "@/server/reader-layout";
import { createWebMetadata } from "@/server/seo/page-metadata";
import { evaluateSanityQuery } from "./fixtures/sanity-query";

// Run real metadata reads and GROQ against a local dataset.
let dataset: Record<string, unknown>[];
const draftSiteName = "Unpublished site";
const reads: URLSearchParams[] = [];
sanityClient.config({
  resolveFetch: () => (input, init) => {
    const request = new Request(input, init);
    const params = new URL(request.url).searchParams;
    reads.push(params);
    if (params.get("perspective") === "drafts") {
      return evaluateSanityQuery(
        request,
        dataset.map((document) =>
          document._type === "settings"
            ? { ...document, title: draftSiteName }
            : document
        )
      );
    }
    return evaluateSanityQuery(request, dataset);
  },
});

function expectPublishedReads(count: number) {
  expect(reads).toHaveLength(count);
  for (const params of reads) {
    expect(params.get("perspective")).toBe("published");
    expect(params.has("resultSourceMap")).toBe(false);
    expect(params.get("cacheMode")).toBe("noStale");
  }
}

const settings = {
  _type: "settings",
  _id: "settings",
  title: "Example site",
  description: "Default site description",
};
const origin = siteUrl.origin;

beforeEach(() => {
  reads.length = 0;
  dataset = [settings];
});

const entries = [
  {
    type: "post",
    legalLanguage: "en",
    read: () => getReaderEntry("ja", { kind: "post", slug: "entry" }, getPost),
  },
  {
    type: "project",
    legalLanguage: "en",
    read: () =>
      getReaderEntry("ja", { kind: "project", slug: "entry" }, getProject),
  },
  {
    type: "legalPage",
    legalLanguage: "ja",
    read: () =>
      getReaderEntry("ja", { kind: "legal", slug: "entry" }, getLegalPage),
  },
];

test.each(entries)(
  "missing $type only performs the document lookup",
  async ({ read }) => {
    await withSanity(undefined, async () => {
      expect(await read()).toBeNull();
      return new Response(null, { status: 404 });
    });
    expectPublishedReads(1);
  }
);

test.each(entries)(
  "published $type includes its layout and metadata in one request",
  async ({ type, legalLanguage, read }) => {
    dataset.push(
      {
        _type: type,
        _id: "entry",
        language: "ja",
        slug: { current: "entry" },
        title: "記事",
      },
      {
        _type: "legalPage",
        _id: "notice",
        language: "en",
        slug: { current: "notice" },
        title: "Notice",
      }
    );
    await withSanity(undefined, async () => {
      const result = await read();
      expect(result?.entry.title).toBe("記事");
      expect(result?.layout.site.name).toBe(settings.title);
      expect(result?.layout.meta?.siteName).toBe(settings.title);
      expect(result?.layout.legal.pages).toHaveLength(1);
      expect(result?.layout.legal.language).toBe(legalLanguage);
      return new Response();
    });
    expectPublishedReads(1);
  }
);

test("preview uses draft layout settings and published metadata in separate reads", async () => {
  dataset.push({
    _type: "post",
    _id: "entry",
    language: "en",
    slug: { current: "entry" },
    title: "Article",
  });
  const response = await withSanity(
    { perspective: "drafts", token: "test-preview-token" },
    async () => {
      const result = await getReaderEntry(
        "en",
        { kind: "post", slug: "entry" },
        getPost
      );
      expect(result?.layout.site.name).toBe(draftSiteName);
      expect(result?.layout.meta?.siteName).toBe(settings.title);
      return new Response();
    }
  );
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(reads).toHaveLength(2);
  expect(reads.map((params) => params.get("perspective"))).toEqual(
    expect.arrayContaining(["drafts", "published"])
  );
});

test.each(["blog", "projects"] as const)(
  "%s descriptions inherit Site Settings when their own fields are empty",
  async (kind) => {
    const page = {
      _id: `page-${kind}-en`,
      _type: "page",
      language: "en",
      route: kind,
      title: "Page heading",
      description: "",
    };
    dataset.push(page);
    const inherited = await createWebMetadata({ kind }, "en");
    expect(inherited?.description).toBe("Default site description");
    expect(inherited?.image).toBe(`${origin}/en/${kind}/opengraph-image`);
    dataset = [
      settings,
      {
        ...page,
        description: "Visible introduction",
        seo: {
          title: "Page heading",
          description: "SEO description",
          noIndex: true,
        },
      },
    ];
    const authored = await createWebMetadata({ kind }, "en");
    expect(authored?.description).toBe("SEO description");
    expect(authored?.noIndex).toBe(true);
  }
);

test.each(["blog", "projects"] as const)(
  "%s pages have self-canonicals and share a collection image without guessing alternate pages",
  async (kind) => {
    const first = await createWebMetadata({ kind, page: 1 }, "en");
    expect(first?.canonical).toBe(`${origin}/en/${kind}`);
    expect(first?.languages).toHaveProperty("ja", `/ja/${kind}`);
    const next = await createWebMetadata({ kind, page: 2 }, "en");
    expect(next?.canonical).toBe(`${origin}/en/${kind}?page=2`);
    expect(next?.image).toBe(`${origin}/en/${kind}/opengraph-image`);
    expect(next?.languages).toEqual({});
    expect(next?.alternateLocales).toEqual([]);
    expect(next?.noIndex).toBeFalsy();
  }
);

test("search and topic filters keep normalized URLs and stay out of the index", async () => {
  const filtered = await createWebMetadata(
    { kind: "blog", page: 2, q: "a & b", tag: "C++" },
    "en"
  );
  expect(filtered?.canonical).toBe(
    `${origin}/en/blog?q=a+%26+b&tag=C%2B%2B&page=2`
  );
  expect(filtered?.noIndex).toBe(true);
  expect(filtered?.languages).toEqual({});
  expect(filtered?.image).toBe(`${origin}/en/blog/opengraph-image`);
});

test.each([
  ["post", "post"],
  ["project", "project"],
  ["legal", "legalPage"],
] as const)(
  "%s metadata respects search visibility without changing document availability",
  async (kind, type) => {
    const route = { kind, slug: "entry" };
    const document = {
      _type: type,
      language: "en",
      slug: { current: route.slug },
      title: "Document title",
      seo: {
        title: "SEO title",
        description: "SEO description",
        noIndex: true,
      },
    };
    dataset.push(document);
    expect((await createWebMetadata(route, "en"))?.noIndex).toBe(true);
    document.seo.noIndex = false;
    expect((await createWebMetadata(route, "en"))?.noIndex).toBe(false);
    dataset = [settings];
    expect(await createWebMetadata(route, "en")).toBeNull();
  }
);

test("post metadata declares the canonical URL and actual translations using published content", async () => {
  dataset.push(
    {
      _type: "post",
      _id: "source",
      language: "en",
      slug: { current: "first post" },
      title: "Article",
      date: "2026-11-01T00:00:00Z",
    },
    {
      _type: "post",
      _id: "target",
      language: "ja",
      slug: { current: "日本語" },
    },
    {
      _type: "translation.metadata",
      translations: [
        { value: { _ref: "source" } },
        { value: { _ref: "target" } },
      ],
    }
  );
  const metadata = await createWebMetadata(
    { kind: "post", slug: "first post" },
    "en"
  );
  expect(metadata).toMatchObject({
    canonical: `${origin}/en/blog/first%20post`,
    languages: {
      en: "/en/blog/first%20post",
      ja: "/ja/blog/%E6%97%A5%E6%9C%AC%E8%AA%9E",
      "x-default": "/en/blog/first%20post",
    },
    type: "article",
    locale: "en_US",
    alternateLocales: ["ja_JP"],
    publishedTime: "2026-11-01T00:00:00Z",
    image: `${origin}/en/blog/first%20post/opengraph-image`,
  });
  expectPublishedReads(1);
});

test("legal metadata only resolves published slugs for the requested language", async () => {
  dataset.push({
    _type: "legalPage",
    language: "ja",
    slug: { current: "oshirase" },
    title: "お知らせ",
  });
  const route = { kind: "legal", slug: "oshirase" } as const;
  expect(await createWebMetadata(route, "en")).toBeNull();
  expect(await createWebMetadata(route, "ja")).toMatchObject({
    canonical: `${origin}/ja/legal/oshirase`,
    languages: { ja: "/ja/legal/oshirase" },
  });
});

test("the homepage upload stays on the homepage and page uploads stay on their own cards", async () => {
  const homepage = "image-default-2400x1260-png";
  const custom = "image-custom-2400x1260-jpg";
  const legal = {
    _type: "legalPage",
    language: "en",
    slug: { current: "privacy" },
    title: "Privacy",
  };
  dataset = [
    {
      ...settings,
      ogImage: { asset: { _ref: homepage }, alt: "Homepage artwork" },
    },
    { _id: homepage },
    { _id: custom },
    legal,
  ];
  const route = { kind: "legal", slug: "privacy" } as const;
  expect(await createWebMetadata({ kind: "home" }, "en")).toMatchObject({
    image: expect.stringContaining("/default-2400x1260.png?w=1200&h=630"),
    imageAlt: "Homepage artwork",
  });
  expect(await createWebMetadata(route, "en")).toMatchObject({
    image: `${origin}/en/legal/privacy/opengraph-image`,
    imageAlt: "Privacy",
  });
  Object.assign(legal, {
    seo: { image: { asset: { _ref: custom }, alt: "Custom artwork" } },
  });
  expect(await createWebMetadata(route, "en")).toMatchObject({
    image: expect.stringContaining("/custom-2400x1260.jpg?w=1200&h=630"),
    imageAlt: "Custom artwork",
  });
});

test.each([
  ["en", "Article"],
  ["ja", "開発記録"],
  ["zh", "开发记录"],
] as const)(
  "standalone %s cards select only published copy",
  async (locale, title) => {
    const slug = "entry";
    const article = {
      _type: "post",
      language: locale,
      slug: { current: slug },
      title,
      seo: { title: "SEO title", description: "Description" },
      content: [{ _type: "block", children: [{ text: "long article" }] }],
      authors: [],
      tags: [],
      image: {},
    };
    dataset.push(article);
    const card = await getEntryCard("post", slug, locale);
    expect(card).toEqual({ title, seo: { ...article.seo, noIndex: false } });
    expectPublishedReads(1);
  }
);

test("homepage and résumé images omit builder and profile details", async () => {
  dataset.push(
    {
      _id: "page-home-en",
      _type: "page",
      route: "home",
      language: "en",
      sections: [{ _type: "heroSection" }],
      seo: { description: "Home description" },
    },
    {
      _type: "resume",
      language: "en",
      firstName: "John",
      lastName: "Smith",
      headerQuote: "Hello",
      experiences: [{}],
      pdf: {},
    }
  );
  expect(await getPageCard("home", "en")).toEqual({
    title: "",
    description: "Home description",
  });
  expect(await getResumeCard("en")).toEqual({
    firstName: "John",
    lastName: "Smith",
    headerQuote: "Hello",
  });
});
