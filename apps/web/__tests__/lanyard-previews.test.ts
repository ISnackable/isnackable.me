import { JSDOM } from "jsdom";
import { expect, test } from "vitest";
import Lanyard from "../src/components/home/lanyard/Lanyard.astro";
import { fixtureDictionary } from "./fixtures/lanyard-data";
import { render } from "./render";

test.each([
  { name: "Alex", detail: "Web", summary: "One line" },
  { name: "Longer Name Here", detail: "Updated detail", summary: "Two\nlines" },
  { name: "トミー", detail: "日本語", summary: "デザイン" },
  { name: "小明", detail: "中文", summary: "设计师" },
])(
  "the initial HTML and worker receive the same profile for $name",
  async ({ name, detail, summary }) => {
    const badgeProfile = {
      ...fixtureDictionary.badgeProfile,
      name,
      details: [detail],
      summary,
    };
    const dictionary = { ...fixtureDictionary, badgeProfile };
    const avatarUrl =
      "https://cdn.sanity.io/images/example/portrait.png?w=512&h=512";
    const html = await render(Lanyard, { dictionary, avatarUrl });
    const { document } = new JSDOM(html).window;
    const config = document
      .querySelector("lanyard-badge")
      ?.getAttribute("data-config");
    expect(JSON.parse(config ?? "{}")).toEqual({
      dictionary,
      avatarUrl,
    });
    const preview = document.querySelector("[data-preview]");
    expect(preview?.textContent).toContain(name);
    expect(preview?.textContent).toContain(detail);
    expect(preview?.textContent).toContain(`@alex-example · ${summary}`);
    expect(preview?.querySelector("img")?.getAttribute("src")).toBe(avatarUrl);
    expect(preview?.querySelector("button, a, canvas, picture")).toBeNull();
    expect(preview?.querySelectorAll("img")).toHaveLength(1);
  }
);

test("a portrait is optional and only front fields appear in the preview", async () => {
  const html = await render(Lanyard, { dictionary: fixtureDictionary });
  const { document } = new JSDOM(html).window;
  const preview = document.querySelector("[data-preview]");
  expect(preview?.querySelector("img")).toBeNull();
  expect(preview?.textContent).toContain("Alex");
  expect(preview?.textContent).not.toContain(
    fixtureDictionary.cardBackProfile.title
  );
});
