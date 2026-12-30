import type { PROJECT_QUERY_RESULT } from "@repo/cms/sanity.types";
import messages from "@repo/internationalization/messages/en.json";
import { expect, test } from "vitest";
import ProjectFacts from "@/components/projects/ProjectFacts.astro";
import { render } from "./render";

const minimalProject: NonNullable<PROJECT_QUERY_RESULT> = {
  _id: "minimal-project",
  _type: "project",
  _updatedAt: "2025-01-01T00:00:00Z",
  title: "Minimal project",
  slug: "minimal-project",
  summary: null,
  role: null,
  organization: null,
  technologies: null,
  status: null,
  startDate: null,
  endDate: null,
  repositoryUrl: null,
  liveUrl: null,
  date: null,
  coverImage: null,
  content: [],
  translations: [],
  settings: null,
  legalLinks: [],
  related: [],
  seo: {
    title: "Minimal project",
    description: "",
    noIndex: false,
  },
};

async function renderFacts(
  overrides: Partial<NonNullable<PROJECT_QUERY_RESULT>> = {}
) {
  return await render(ProjectFacts, {
    project: { ...minimalProject, ...overrides },
    copy: messages.web.content,
    locale: "en",
  });
}

test("existing projects without optional details render no empty metadata panel", async () => {
  expect(await renderFacts()).toBe("");
});

test("only ongoing projects describe a missing end date as present", async () => {
  const ongoing = await renderFacts({
    startDate: "2025-01-01",
    status: "inProgress",
  });
  expect(ongoing).toContain("Jan 2025 — Present");
  const completed = await renderFacts({
    startDate: "2025-01-01",
    status: "completed",
  });
  expect(completed).toContain("Jan 2025");
  expect(completed).not.toContain("Present");
  expect(await renderFacts({ startDate: "invalid" })).not.toContain(
    "Invalid Date"
  );
});

test("project source and demo actions remain real external links", async () => {
  const html = await renderFacts({
    repositoryUrl: "https://github.com/example/project",
    liveUrl: "https://example.com",
    technologies: ["TypeScript"],
  });
  expect(html).toContain('href="https://github.com/example/project"');
  expect(html).toContain('href="https://example.com"');
  expect(html).toContain('rel="noopener noreferrer"');
  expect(html).toContain("TypeScript");
  expect(html).not.toContain("<button");
});
