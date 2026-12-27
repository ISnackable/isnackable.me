import {
  childDocumentList,
  childList,
  createStudioStructure,
} from "@repo/cms/__tests__/structure-fixture";
import { pageRoutes } from "@repo/cms/content/pages";
import { localizedSchemaTypes } from "@repo/cms/studio/localization";
import { defaultLocale } from "@repo/internationalization/locales";
import { evaluate, parse } from "groq-js";
import { expect, test } from "vitest";

test.each(pageRoutes)(
  "%s opens its source singleton with the route's initial value template",
  async (route) => {
    const root = await createStudioStructure();
    const pages = childList(root.items.find((item) => item.id === "pages"));
    expect(
      pages.items.slice(0, pageRoutes.length).map((item) => item.id)
    ).toEqual(pageRoutes);
    expect(pages.items.find((item) => item.id === route)).toMatchObject({
      singletonDocumentId: `page-${route}-en`,
      child: {
        type: "document",
        options: { id: `page-${route}-en`, type: "page", template: route },
      },
    });
  }
);

const collections = localizedSchemaTypes.filter((type) => type !== "page");

test.each(collections)(
  "%s lists only source-language content",
  async (type) => {
    const result = await createStudioStructure();
    const pages = childList(result.items.find((entry) => entry.id === "pages"));
    const items = ["resume", "legalPage"].includes(type)
      ? pages.items
      : result.items;
    const item = items.find((entry) => entry.id === type);
    expect(item).toMatchObject({
      child: {
        type: "documentList",
        schemaTypeName: type,
      },
    });
    const { filter, params } = childDocumentList(item).options;
    const dataset = [
      { _id: "source", _type: type, language: defaultLocale },
      { _id: "translation", _type: type, language: "ja" },
      { _id: "other-type", _type: "other", language: defaultLocale },
      { _id: "policy", _type: "legalPage" },
    ];
    const documents = await (
      await evaluate(parse(`*[${filter}]._id`), { dataset, params })
    ).get();
    expect(documents).toEqual(["source"]);
  }
);

test("Pages and Site Settings are singletons, collections remain available", async () => {
  const result = await createStudioStructure();
  expect(result.items.some((item) => item.id === "page")).toBe(false);
  expect(result.items.find((item) => item.id === "settings")).toMatchObject({
    singletonDocumentId: "settings",
  });
  expect(result.items.slice(0, 2).map((item) => item.id)).toEqual([
    "pages",
    "settings",
  ]);
  const pages = childList(result.items.find((item) => item.id === "pages"));
  for (const id of ["resume", "legalPage"]) {
    expect(result.items.some((item) => item.id === id)).toBe(false);
    expect(
      childDocumentList(pages.items.find((item) => item.id === id))
    ).toMatchObject({
      schemaTypeName: id,
    });
  }
  expect(result.items.find((item) => item.id === "post")?.title).toBe(
    "All posts"
  );
  expect(result.items.find((item) => item.id === "project")?.title).toBe(
    "All projects"
  );
});
