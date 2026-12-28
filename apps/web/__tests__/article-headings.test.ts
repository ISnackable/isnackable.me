import type { PortableTextBlock } from "@portabletext/types";
import {
  getHeadingAnchors,
  getTableOfContents,
} from "@repo/cms/content/rich-text/headings";
import { expect, test } from "vitest";
import PortableText from "../src/components/content/RichText.astro";
import { render } from "./render";

test("article anchors match contents links for marked and CJK headings", async () => {
  const content: PortableTextBlock[] = [
    {
      _type: "block",
      _key: "heading",
      style: "h2",
      markDefs: [],
      children: [
        { _type: "span", _key: "a", text: "Using ", marks: [] },
        { _type: "span", _key: "b", text: "TypeScript", marks: ["code"] },
        {
          _type: "span",
          _key: "c",
          text: " 読みやすい文章",
          marks: ["strong"],
        },
      ],
    },
  ];
  const html = await render(PortableText, { value: content });
  const [item] = getTableOfContents(content);
  expect(item.url).toBe("using-typescript-読みやすい文章");
  expect(html).toContain(`id="${item.url}"`);
  expect(html).toContain("<code>TypeScript</code>");
  expect(html).toContain(`href="#${item.url}"`);
});

test("duplicate and punctuation-only headings keep unique links in rendered articles", async () => {
  const content: PortableTextBlock[] = [
    "Hello",
    "Hello",
    "Hello-2",
    "!!!",
    "???",
    "日本語",
  ].map((text, index) => ({
    _type: "block",
    _key: `heading-${index}`,
    style: "h2",
    markDefs: [],
    children: [{ _type: "span", _key: "text", text, marks: [] }],
  }));
  const anchors = getHeadingAnchors(content);
  expect(anchors.map(({ id }) => id)).toEqual([
    "hello",
    "hello-2",
    "hello-2-2",
    "heading",
    "heading-2",
    "日本語",
  ]);
  const html = await render(PortableText, { value: content });
  for (const item of getTableOfContents(content)) {
    expect(html).toContain(`id="${item.url}"`);
    expect(html).toContain(`href="#${item.url}"`);
  }
});

test("rendering a body leaves the original heading available for repeated reads", async () => {
  const content: PortableTextBlock[] = [
    {
      _type: "block",
      _key: "intro",
      style: "h2",
      markDefs: [],
      children: [{ _type: "span", _key: "a", text: "Overview", marks: [] }],
    },
  ];
  const original = structuredClone(content);
  const html = await render(PortableText, { value: content });
  expect(html).toContain('href="#overview"');
  expect(content).toEqual(original);
  expect(await render(PortableText, { value: content })).toBe(html);
});

test("article heading IDs do not collide with the comments section", async () => {
  const content: PortableTextBlock[] = [
    {
      _type: "block",
      _key: "heading",
      style: "h2",
      markDefs: [],
      children: [
        { _type: "span", _key: "span", text: "Comments heading", marks: [] },
      ],
    },
  ];
  expect(getTableOfContents(content)[0].url).toBe("comments-heading-2");
  expect(await render(PortableText, { value: content })).toContain(
    'href="#comments-heading-2"'
  );
});
