import { getReadingTime } from "@repo/cms/content/rich-text/reading-time";
import { RESUME_LANGUAGES_QUERY } from "@repo/cms/queries/resume";
import { schemaTypes } from "@repo/cms/schemas";
import {
  i18nLocales,
  localizedSchemaTypes,
} from "@repo/cms/studio/localization";
import {
  defaultLocale,
  locales,
  resolveLocale,
} from "@repo/internationalization/locales";
import en from "@repo/internationalization/messages/en.json";
import ja from "@repo/internationalization/messages/ja.json";
import zh from "@repo/internationalization/messages/zh.json";
import { evaluate, parse } from "groq-js";
import { expect, test } from "vitest";

const dictionaries = { en, ja, zh };
const TOKENS = /\{([^{}]+)\}/g;

function describeMessages(value: unknown, path = ""): Record<string, string> {
  if (typeof value === "string") {
    expect(value.trim().length, path).toBeGreaterThan(0);
    return {
      [path]: JSON.stringify(
        [...value.matchAll(TOKENS)].map((match) => match[1]).sort()
      ),
    };
  }
  if (value && typeof value === "object") {
    return Object.assign(
      {},
      ...Object.entries(value).map(([key, child]) =>
        describeMessages(child, `${path}.${key}`)
      )
    );
  }
  throw new Error(`Unexpected message value at ${path}`);
}

for (const locale of locales) {
  test(`${locale} messages have matching keys and interpolation tokens`, () => {
    expect(describeMessages(dictionaries[locale])).toEqual(
      describeMessages(en)
    );
  });

  test(`${locale} reading labels use the selected language`, () => {
    const readingTime = dictionaries[locale].web.content.readTime.replace(
      "{minutes}",
      String(getReadingTime([]))
    );
    expect(readingTime).not.toContain("{minutes}");
    expect(readingTime).toContain("1");
    expect(readingTime.includes("min read")).toBe(locale === "en");
  });
}

test("routing, Studio and the UI dictionaries share the same languages", () => {
  expect(i18nLocales.map((locale) => locale.id)).toEqual(locales);
  expect(Object.keys(dictionaries)).toEqual(locales);
});

test.each(localizedSchemaTypes)(
  "%s starts in the source language and is translated through Studio",
  (name) => {
    const schema = schemaTypes.find((item) => item.name === name);
    expect(schema).toMatchObject({
      type: "document",
      fields: expect.arrayContaining([
        expect.objectContaining({
          name: "language",
          readOnly: true,
          hidden: true,
          initialValue: defaultLocale,
          options: {
            list: i18nLocales.map(({ id, title }) => ({ title, value: id })),
          },
        }),
      ]),
    });
  }
);

test("résumé metadata only advertises complete translations", async () => {
  const dataset = [
    { _type: "resume", language: "en", firstName: "Test", lastName: "User" },
    { _type: "resume", language: "ja", firstName: "", lastName: "User" },
    { _type: "resume", language: "zh", firstName: "Test" },
  ];
  const result = await (
    await evaluate(parse(RESUME_LANGUAGES_QUERY), { dataset })
  ).get();
  expect(result).toEqual([{ language: "en" }]);
});

test("regional and unsupported locales resolve consistently for dictionaries", () => {
  expect(resolveLocale("JA-jp")).toBe("ja");
  expect(resolveLocale("zh-CN")).toBe("zh");
  expect(resolveLocale("unsupported")).toBe(defaultLocale);
});
