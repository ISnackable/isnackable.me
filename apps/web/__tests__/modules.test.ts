import { getHeadingAnchors } from "@repo/cms/content/rich-text/headings";
import { toPlainText } from "@repo/cms/content/rich-text/plain-text";
import { validateModuleAnchors } from "@repo/cms/modules/anchors";
import { defineModule } from "@repo/cms/modules/define-module";
import { BLOG_INDEX_QUERY, POST_QUERY } from "@repo/cms/queries/blog";
import { PAGE_QUERY } from "@repo/cms/queries/pages";
import { evaluate, parse } from "groq-js";
import { JSDOM } from "jsdom";
import { expect, test } from "vitest";
import PortableText from "../src/components/content/RichText.astro";
import VisualModuleView from "../src/components/content/VisualModule.astro";
import {
  codeFixture,
  moduleFixtures,
  textBlocks,
} from "./fixtures/cms-modules";
import { render } from "./render";

test("the same four module renderers work in page sections and Portable Text", async () => {
  const article = await render(PortableText, { value: moduleFixtures });
  const pages = await Promise.all(
    moduleFixtures.map((node) => render(VisualModuleView, { node }))
  );
  for (const [index, module] of moduleFixtures.entries()) {
    const page = pages[index];
    expect(page).toContain(`data-module="${module._type}"`);
    expect(article).toContain(`data-module="${module._type}"`);
    expect(article).toContain(`id="module-${module._key}"`);
  }
  expect(article).toContain('alt="A diagram"');
  expect(article).toContain("System sketch");
  expect(article).toContain('href="https://example.com/source"');
  expect(article).toContain('data-slot="accordion-trigger"');
  expect(article).toContain("Reader-facing explanation.");
  expect(article).toContain("The complete explanation.");
  expect(article).toContain("<h2");
  expect(article).toContain('<h2 data-module-title="true">A useful note</h2>');
});

test("unknown code languages render as escaped plain text", async () => {
  const html = await render(PortableText, {
    value: [{ ...codeFixture, language: "unsupported-language" }],
  });
  const code = new JSDOM(html).window.document.querySelector("pre code");
  expect(code?.textContent).toBe(codeFixture.code);
  expect(code?.children).toHaveLength(0);
});

test.each([
  ["batchfile", "@echo off\necho Hello"],
  ["golang", 'package main\n\nfunc main() { println("東京") }\n'],
  ["mysql", "SELECT 1;"],
  ["markup", '<p title="a & b">Hello</p>'],
  ["webmanifest", '{"name": "Café"}'],
])("highlights %s without changing the source", async (language, source) => {
  const html = await render(PortableText, {
    value: [{ ...codeFixture, language, code: source }],
  });
  const code = new JSDOM(html).window.document.querySelector("pre code");
  expect(code?.textContent).toBe(source);
  expect(code?.querySelectorAll("span").length).toBeGreaterThan(0);
});

test("article code supports keyboard scrolling and announces copy feedback", async () => {
  const html = await render(PortableText, { value: [codeFixture] });
  const { document } = new JSDOM(html).window;
  const code = document.querySelector('[data-slot="code-block-content"]');
  expect(code?.getAttribute("tabindex")).toBe("0");
  expect(code?.getAttribute("aria-label")).toBe(codeFixture.filename);
  expect(code?.querySelector("code")?.textContent).toBe(codeFixture.code);
  expect(document.querySelector('[aria-live="polite"]')).not.toBeNull();
});

test("article images with unresolved assets omit the entire figure", async () => {
  const image = { _type: "image", _key: "a", asset: null, caption: "Photo" };
  const html = await render(PortableText, { value: [image] });
  expect(html).not.toContain("<figure");
  expect(html).not.toContain("Photo");
});

test("Studio highlights render with module content and heading permalinks", async () => {
  const title = {
    ...textBlocks("Overview")[0],
    style: "h2",
    children: [
      { _type: "span", _key: "title", text: "Overview", marks: ["highlight"] },
    ],
  };
  const html = await render(PortableText, {
    value: [title, ...moduleFixtures, codeFixture],
  });
  expect(html).toContain("<mark>Overview</mark>");
  expect(html).toContain('href="#overview"');
  expect(html).toContain(codeFixture.filename);
  for (const module of moduleFixtures) {
    expect(html).toContain(`data-module="${module._type}"`);
  }
});

test.each([
  ["/ja/blog/offline", 3],
  ["https://example.org/site", 3],
  ["mailto:editor@example.org", 3],
  ["java\nscript:alert(1)", 0],
  ["https://secret@example.org", 0],
  ["data:text/html,invalid", 0],
  ["file:///private/notes", 0],
] as const)(
  "Portable Text link policy applies inside and outside modules for %s",
  async (href, linkCount) => {
    const body = [
      {
        ...textBlocks("Read more")[0],
        markDefs: [{ _key: "target", _type: "link", href, openInNewTab: true }],
        children: [
          { _type: "span", _key: "link", text: "Read more", marks: ["target"] },
        ],
      },
    ];
    const html = await render(PortableText, {
      value: [
        ...body,
        { ...moduleFixtures[0], body },
        { ...moduleFixtures[3], items: [{ _key: "item", title: "FAQ", body }] },
      ],
    });
    const { document } = new JSDOM(html).window;
    expect(document.body.textContent?.match(/Read more/g)).toHaveLength(3);
    const links = document.querySelectorAll("a");
    expect(links).toHaveLength(linkCount);
    for (const link of links) {
      expect(link.getAttribute("href")).toBe(href);
      expect(link.target).toBe("_blank");
      expect(link.rel).toBe("noreferrer");
    }
  }
);

test("hidden modules render no content and visible placements preserve their anchors", async () => {
  const [callout] = moduleFixtures;
  const styled = {
    ...callout,
    attributes: {
      uid: "reader-note",
      hidden: false,
    },
  };
  const html = await render(VisualModuleView, { node: styled });
  expect(html).toContain('id="reader-note"');
  expect(
    await render(VisualModuleView, {
      node: {
        ...styled,
        attributes: { ...styled.attributes, hidden: true },
      },
    })
  ).toBe("");
});

test("ordinary quotations use the existing Portable Text style and inline formatting", async () => {
  const content = [
    {
      ...textBlocks("An ordinary quotation")[0],
      style: "blockquote",
      children: [
        {
          _type: "span",
          _key: "quote-text",
          text: "An ordinary quotation",
          marks: ["em"],
        },
      ],
    },
  ];
  const html = await render(PortableText, { value: content });
  expect(html).toContain("<blockquote>");
  expect(html).toContain("<em>An ordinary quotation</em>");
  expect(html).not.toContain('data-module="quoteModule"');
  expect(toPlainText(content)).toBe("An ordinary quotation");
});

test("the module wrapper preserves the Sanity schema contract and existing editor configuration", () => {
  const fields = [{ name: "title", type: "string", group: "copy" }];
  const groups = [{ name: "copy", title: "Copy", default: true }];
  const preview = { select: { title: "title" } };
  const options = { collapsible: false };
  const definition = {
    name: "exampleModule",
    type: "object" as const,
    fields,
    groups,
    preview,
    options,
  };
  const schema = defineModule(definition);
  expect(schema.name).toBe(definition.name);
  expect(schema.type).toBe("object");
  expect(schema.preview).toBe(preview);
  expect(schema.options).toBe(options);
  expect(schema.fields.slice(0, -1)).toEqual(fields);
  expect(schema.groups?.slice(0, -1)).toEqual(groups);
  expect(schema.fields.at(-1)?.name).toBe("attributes");
  expect(definition.fields).toEqual([
    { name: "title", type: "string", group: "copy" },
  ]);
  expect(definition.groups).toEqual([
    { name: "copy", title: "Copy", default: true },
  ]);
});

test("anchors reject collisions and headings avoid module destinations", () => {
  expect(
    validateModuleAnchors([
      { _key: "a", _type: "calloutModule", attributes: { uid: "notes" } },
      { _key: "b", _type: "quoteModule", attributes: { uid: "notes" } },
    ])
  ).toContain("notes");
  expect(
    validateModuleAnchors([
      { _key: "a", _type: "aboutSection", attributes: { uid: "about" } },
    ])
  ).toContain("about");
  const content = [
    { ...textBlocks("A useful note")[0], style: "h2" },
    { ...moduleFixtures[0], attributes: { uid: "a-useful-note" } },
  ];
  const [heading] = getHeadingAnchors(content);
  expect(heading.id).toBe("a-useful-note-2");
  expect(
    validateModuleAnchors([
      ...textBlocks("A paragraph does not render a module ID"),
      { ...moduleFixtures[0], attributes: { uid: "module-text" } },
    ])
  ).toBe(true);
});

test("page and article projections preserve modules without private fields", async () => {
  const modules = [
    ...structuredClone(moduleFixtures),
    { ...moduleFixtures[0], _key: "hidden", attributes: { hidden: true } },
  ];
  const dataset = [
    {
      _id: "page-home-en",
      _type: "page",
      route: "home",
      language: "en",
      sections: modules.map((module) => ({
        ...module,
        privateNote: "Internal",
      })),
    },
    {
      _id: "post",
      _type: "post",
      slug: { current: "post" },
      language: "en",
      content: modules,
    },
    {
      _id: "image-example-2000x1000-png",
      _type: "sanity.imageAsset",
      url: "https://cdn.sanity.io/images/example/production/example-2000x1000.png",
      metadata: { dimensions: { width: 2000, height: 1000 } },
    },
  ];
  // GROQ resolves images from stored references, not frontend fixture projections.
  for (const module of dataset[0].sections ?? []) {
    if (module._type === "galleryModule") {
      for (const image of module.images ?? []) {
        Object.assign(image, {
          asset: { _ref: "image-example-2000x1000-png" },
        });
      }
    }
  }
  const params = { locale: "en", route: "home", slug: "post" };
  const [page, post] = await Promise.all(
    [PAGE_QUERY, POST_QUERY].map(
      async (query) =>
        await (await evaluate(parse(query), { dataset, params })).get()
    )
  );
  expect(page.sections.map((module: { _key: string }) => module._key)).toEqual([
    "note",
    "gallery",
    "quote",
    "accordion",
  ]);
  expect(post.content.map((module: { _key: string }) => module._key)).toEqual([
    "note",
    "gallery",
    "quote",
    "accordion",
  ]);
  expect(page.sections[0]).not.toHaveProperty("privateNote");
  expect(page.sections[1].images[0].asset.url).toContain("cdn.sanity.io");
});

test("module text participates in reading text and blog search while hidden text stays out", async () => {
  const content = [
    ...moduleFixtures,
    {
      ...moduleFixtures[0],
      attributes: { hidden: true },
      body: textBlocks("secretphrase"),
    },
  ];
  const plain = toPlainText(content);
  expect(plain).toContain("Reader-facing explanation");
  expect(plain).toContain("complete explanation");
  expect(plain).not.toContain("secretphrase");
  const dataset = [
    {
      _id: "article",
      _type: "post",
      language: "en",
      slug: { current: "article" },
      title: "Example",
      content,
    },
  ];
  const find = async (search: string) => {
    const params = {
      locale: "en",
      topic: "",
      search: [search],
      start: 0,
      end: 6,
    };
    return await (
      await evaluate(parse(BLOG_INDEX_QUERY, { params }), { dataset, params })
    ).get();
  };
  expect((await find("explanation*")).total).toBe(1);
  expect((await find("secretphrase*")).total).toBe(0);
});
