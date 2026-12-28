import { resolveSiteSettings } from "@repo/cms/content/site";
import { selectLegalLinks } from "@repo/cms/data/navigation";
import { LEGAL_PAGE_QUERY } from "@repo/cms/queries/legal";
import { LEGAL_LINKS_QUERY } from "@repo/cms/queries/navigation";
import { LEGAL_CARD_QUERY } from "@repo/cms/queries/social";
import ja from "@repo/internationalization/messages/ja.json";
import { evaluate, parse } from "groq-js";
import { JSDOM } from "jsdom";
import { expect, test } from "vitest";
import Footer from "../src/components/layout/Footer.astro";
import { render } from "./render";

const { DOMParser } = new JSDOM().window;
const notice = {
  _id: "first-notice",
  slug: "site-notice",
  title: "Site notice",
};
const disclaimer = {
  _id: "second-notice",
  slug: "disclaimer",
  title: "Disclaimer",
};
const localizedNotice = "サイトに関するお知らせ";

async function renderFooterNavigation(dataset: object[]) {
  const result = await evaluate(parse(LEGAL_LINKS_QUERY), {
    dataset,
    params: { locale: "ja", defaultLocale: "en" },
  });
  const legal = selectLegalLinks(await result.get(), "ja");
  const footer = await render(Footer, {
    dictionary: ja,
    locale: "ja",
    site: resolveSiteSettings(null),
    legal,
  });
  const document = new DOMParser().parseFromString(footer, "text/html");
  return document.querySelector("footer nav");
}

test("the footer omits Legal when the CMS has no legal pages", async () => {
  const navigation = await renderFooterNavigation([]);

  expect(navigation?.textContent).not.toContain(ja.web.footer.legal);
  expect(navigation?.querySelector('a[href="/ja/files"]')).toBeNull();
});

test("a document missing its language is excluded from the footer, legal page and share card", async () => {
  const dataset = [
    { ...notice, _type: "legalPage", slug: { current: notice.slug } },
  ];
  const navigation = await renderFooterNavigation(dataset);
  expect(navigation?.textContent).not.toContain(notice.title);
  const params = { locale: "en", slug: notice.slug };
  const results = await Promise.all(
    [LEGAL_PAGE_QUERY, LEGAL_CARD_QUERY].map(async (query) =>
      (await evaluate(parse(query), { dataset, params })).get()
    )
  );
  expect(results).toEqual([null, null]);
});

test("the footer links to the English policy until a translation is published", async () => {
  const navigation = await renderFooterNavigation([localizedDataset[0]]);

  const link = navigation?.querySelector('a[href="/en/legal/site-notice"]');
  expect(link?.textContent).toBe(notice.title);
  expect(link?.getAttribute("hreflang")).toBe("en");
  expect(navigation?.querySelector("details")).toBeNull();
});

const localizedDataset = [
  {
    ...notice,
    _type: "legalPage",
    language: "en",
    slug: { current: notice.slug },
  },
  {
    _id: "notice-ja",
    _type: "legalPage",
    language: "ja",
    slug: { current: "oshirase" },
    title: localizedNotice,
    description: "日本語版",
    content: [
      {
        _key: "text",
        _type: "block",
        children: [{ _key: "span", _type: "span", text: "日本語の本文" }],
      },
    ],
  },
  {
    _id: "notice-translations",
    _type: "translation.metadata",
    translations: [
      { value: { _type: "reference", _ref: notice._id } },
      { value: { _type: "reference", _ref: "notice-ja" } },
    ],
  },
];

test("a single legal page uses its translated document title and slug", async () => {
  const navigation = await renderFooterNavigation(localizedDataset);
  expect(
    navigation?.querySelector('a[href="/ja/legal/oshirase"]')?.textContent
  ).toBe(localizedNotice);
});

test("legal detail queries return the localized document and expose its translations", async () => {
  const query = parse(LEGAL_PAGE_QUERY);
  const read = async (locale: string, slug: string) =>
    (
      await evaluate(query, {
        dataset: localizedDataset,
        params: { locale, slug },
      })
    ).get();

  expect(await read("ja", "oshirase")).toMatchObject({
    title: localizedNotice,
    description: "日本語版",
    content: [{ children: [{ text: "日本語の本文" }] }],
  });
  expect(await read("ja", notice.slug)).toBeNull();
  expect(await read("en", notice.slug)).toMatchObject({
    title: notice.title,
    translations: expect.arrayContaining([
      expect.objectContaining({ language: "ja", slug: "oshirase" }),
    ]),
  });
});

test("multiple legal pages are listed under a localized disclosure", async () => {
  const navigation = await renderFooterNavigation(
    [{ ...notice, title: localizedNotice }, disclaimer].map((page) => ({
      ...page,
      _type: "legalPage",
      language: "ja",
      slug: { current: page.slug },
    }))
  );
  const details = navigation?.querySelector("details");

  expect(details?.querySelector("summary")?.textContent).toBe(
    ja.web.footer.legal
  );
  expect(
    [...(details?.querySelectorAll("a") ?? [])].map((link) => [
      link.getAttribute("href"),
      link.textContent,
    ])
  ).toEqual([
    ["/ja/legal/site-notice", localizedNotice],
    ["/ja/legal/disclaimer", "Disclaimer"],
  ]);
});
