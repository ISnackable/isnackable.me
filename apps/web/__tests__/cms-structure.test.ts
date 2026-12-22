import {
  childDocumentList,
  childList,
  createStudioStructure,
  resolveStudioPage,
} from "@repo/cms/__tests__/structure-fixture";
import { pageRoutes } from "@repo/cms/content/pages";
import {
  defaultLocaleId,
  localizedSchemaTypes,
} from "@repo/cms/studio/localization";
import { evaluate, parse } from "groq-js";
import { expect, test } from "vitest";

test.each(pageRoutes)(
  "%s opens its existing source document directly",
  async (route) => {
    const id = route === "home" ? "page-home-en" : `generated-${route}-id`;
    const dataset = [
      { _id: "translation", _type: "page", route, language: "ja" },
      { _id: "other-route", _type: "page", route: "other", language: "en" },
      { _id: `drafts.${id}`, _type: "page", route, language: defaultLocaleId },
    ];
    const { root, context } = createStudioStructure(
      async (query, params, options) => {
        expect(options).toMatchObject({
          perspective: context.perspectiveStack,
          useCdn: false,
        });
        return (await evaluate(parse(query), { dataset, params })).get();
      }
    );
    const pages = childList(root.items.find((item) => item.id === "pages"));
    expect(
      pages.items.slice(0, pageRoutes.length).map((item) => item.id)
    ).toEqual(pageRoutes);
    expect(await resolveStudioPage(pages, route, context)).toMatchObject({
      type: "document",
      options: { id, type: "page" },
    });
  }
);

test.each(pageRoutes)(
  "missing %s offers the correct creation template",
  async (route) => {
    const { root, context } = createStudioStructure();
    const pages = childList(root.items.find((item) => item.id === "pages"));
    expect(await resolveStudioPage(pages, route, context)).toMatchObject({
      type: "documentList",
      schemaTypeName: "page",
      options: { params: { route, language: defaultLocaleId } },
      initialValueTemplates: [
        { templateId: `page-${route}-${defaultLocaleId}` },
      ],
    });
  }
);

const collections = localizedSchemaTypes
  .filter((type) => type !== "page")
  .map((type) => ({
    type,
    expected: type === "legalPage" ? ["source", "policy"] : ["source"],
  }));

test.each(collections)(
  "$type lists source content once and keeps its creation template",
  async ({ type, expected }) => {
    const { root: result } = createStudioStructure();
    const pages = childList(result.items.find((entry) => entry.id === "pages"));
    const items = ["resume", "legalPage"].includes(type)
      ? pages.items
      : result.items;
    const item = items.find((entry) => entry.id === type);
    expect(item).toMatchObject({
      child: {
        type: "documentList",
        schemaTypeName: type,
        initialValueTemplates: [{ templateId: `${type}-${defaultLocaleId}` }],
      },
    });
    const { filter, params } = childDocumentList(item).options;
    const dataset = [
      { _id: "source", _type: type, language: defaultLocaleId },
      { _id: "translation", _type: type, language: "ja" },
      { _id: "other-type", _type: "other", language: defaultLocaleId },
      { _id: "policy", _type: "legalPage" },
    ];
    const documents = await (
      await evaluate(parse(`*[${filter}]._id`), { dataset, params })
    ).get();
    expect(documents).toEqual(expected);
  }
);

test("Pages and Site Settings come first, without the removed Profile collection", () => {
  const { root: result } = createStudioStructure();
  expect(result.items.some((item) => item.id === "profile")).toBe(false);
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
