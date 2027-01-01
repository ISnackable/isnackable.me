import { expect, test } from "vitest";

import en from "@repo/internationalization/messages/en.json";
import ja from "@repo/internationalization/messages/ja.json";

import Pagination from "@/components/Pagination.astro";

import { render } from "./render";

test("project pagination links to real localized pages and omits page one", async () => {
  const html = await render(Pagination, {
    copy: ja.web.pagination,
    locale: "ja",
    route: { kind: "projects", page: 2 },
    pageCount: 3,
  });

  expect(html).toContain(ja.web.pagination.projects);
  expect(html).toContain('href="/ja/projects"');
  expect(html).toContain('href="/ja/projects?page=3"');
  expect(html).toContain("3 ページ中 2 ページ");
});

test("blog pagination retains search filters and hides single-page navigation", async () => {
  const props = {
    copy: en.web.pagination,
    locale: "en",
    route: { kind: "blog", page: 1, tag: "C++" },
    pageCount: 2,
  };
  const html = await render(Pagination, props);

  expect(html).toContain('href="/en/blog?tag=C%2B%2B&amp;page=2"');
  expect(await render(Pagination, { ...props, pageCount: 1 })).toBe("");
});
