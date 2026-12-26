import { POST_QUERY } from "@repo/cms/queries/blog";
import { getGiscusConfig, giscusLanguage } from "@repo/comments/config";
import zh from "@repo/internationalization/messages/zh.json";
import { evaluate, parse } from "groq-js";
import { expect, test } from "vitest";
import Comments from "@/components/Comments.astro";
import { articleDiscussionTerm } from "@/lib/comments";
import { render } from "./render";

test("comments require a complete repository/category configuration", () => {
  expect(getGiscusConfig({})).toBeNull();
  const env = {
    GISCUS_REPO: " owner/repo ",
    GISCUS_REPO_ID: "repo-id",
    GISCUS_CATEGORY: "Comments",
    GISCUS_CATEGORY_ID: "category-id",
  };
  expect(getGiscusConfig(env)).toEqual({
    repo: "owner/repo",
    repoId: "repo-id",
    category: "Comments",
    categoryId: "category-id",
  });
  expect(getGiscusConfig({ ...env, GISCUS_CATEGORY_ID: "" })).toBeNull();
  expect(
    getGiscusConfig({ ...env, GISCUS_REPO: "https://github.com/owner/repo" })
  ).toBeNull();
  expect(getGiscusConfig({ ...env, GISCUS_REPO: "owner/.." })).toBeNull();
  expect(getGiscusConfig({ ...env, GISCUS_REPO_ID: "ghp_secret" })).toBeNull();
  expect(getGiscusConfig({ ...env, GISCUS_CATEGORY_ID: "bad id" })).toBeNull();
  expect(getGiscusConfig({ ...env, GISCUS_CATEGORY: "bad\nid" })).toBeNull();
});

test("configured discussions render the widget with a stable, localized identity", async () => {
  const config = getGiscusConfig({
    GISCUS_REPO: "owner/public.site",
    GISCUS_REPO_ID: "MDEwOlJlcG9zaXRvcnkxMjM=",
    GISCUS_CATEGORY: "💬 Comments",
    GISCUS_CATEGORY_ID: "DIC_kwDOabc-123",
  });
  expect(config).not.toBeNull();
  const html = await render(Comments, {
    config,
    copy: zh.web.blog.discovery,
    locale: "zh",
    term: articleDiscussionTerm("fixture"),
  });
  expect(html).toContain(
    'href="https://github.com/owner/public.site/discussions"'
  );
  expect(html).toContain(zh.web.blog.discovery.githubDiscussions);
  expect(html).toContain('<giscus-widget repo="owner/public.site"');
  expect(html).toContain('repoid="MDEwOlJlcG9zaXRvcnkxMjM="');
  expect(html).toContain('categoryid="DIC_kwDOabc-123"');
  expect(html).toContain('lang="zh-CN"');
  expect(html).toContain('term="post:fixture"');
  expect(html).toContain('mapping="specific"');
});

test("discussion identities survive slug changes and supported locales map to Giscus languages", () => {
  expect(articleDiscussionTerm("drafts.example-id")).toBe("post:example-id");
  expect(articleDiscussionTerm("example-id")).toBe("post:example-id");
  expect(["en", "ja", "zh"].map(giscusLanguage)).toEqual(["en", "ja", "zh-CN"]);
});

test.each([undefined, true, false])(
  "article comment preference %s is opt-out",
  async (commentsEnabled) => {
    const params = { locale: "en", slug: "article" };
    const dataset = [
      {
        _id: "article",
        _type: "post",
        language: "en",
        slug: { current: "article" },
        commentsEnabled,
      },
    ];
    const post = await (
      await evaluate(parse(POST_QUERY), { dataset, params })
    ).get();
    expect(post.commentsEnabled).toBe(commentsEnabled !== false);
  }
);
