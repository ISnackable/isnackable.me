import { evaluate, parse } from "groq-js";
import { afterAll, expect, test, vi } from "vitest";
import blueprint from "../sanity.blueprint";

vi.hoisted(() => {
  vi.stubEnv("PUBLIC_SANITY_PROJECT_ID", "example");
  vi.stubEnv("PUBLIC_SANITY_DATASET", "editorial-test");
});
afterAll(() => vi.unstubAllEnvs());

test("both Functions subscribe only to the configured dataset", () => {
  const resource = { type: "dataset", id: "example.editorial-test" };
  expect(blueprint().resources).toMatchObject([
    {
      name: "invalidate-sync-tags",
      type: "sanity.function.sync-tag-invalidate",
      event: { resource },
    },
    {
      name: "auto-tag",
      type: "sanity.function.document",
      event: { resource },
    },
  ]);
});

const resource = blueprint().resources?.find(
  (item) => item.name === "auto-tag"
);
if (resource?.type !== "sanity.function.document") {
  throw new Error("Expected the auto-tag document function resource.");
}
// BlueprintModule erases resource-specific properties from its return type.
const eventConfig = (
  resource as typeof resource & {
    event: { filter: string; projection: string };
  }
).event;

test.each(["post", "project"])(
  "the %s trigger handles creation and source edits, but never its own label writes",
  async (_type) => {
    const after = {
      _id: "item",
      _type,
      title: "Original",
      summary: "Summary",
      tags: ["security"],
    };
    const trigger = parse(eventConfig.filter, { mode: "delta" });
    const matches = async (before: unknown, value: unknown) =>
      await (
        await evaluate(trigger, { root: value, before, after: value })
      ).get();
    expect(await matches(null, after)).toBe(true);
    expect(await matches(after, { ...after, title: "Changed title" })).toBe(
      true
    );
    expect(await matches(after, { ...after, summary: "Changed summary" })).toBe(
      true
    );
    expect(
      await matches(after, { ...after, description: "Changed description" })
    ).toBe(true);
    expect(
      await matches(after, {
        ...after,
        content: [{ _type: "block", children: [] }],
      })
    ).toBe(true);
    expect(
      await matches(after, { ...after, tags: ["security", "docker"] })
    ).toBe(false);
    expect(
      await matches(after, { ...after, technologies: ["TypeScript", "React"] })
    ).toBe(false);
  }
);

test("the trigger excludes other document types and includes revision metadata", async () => {
  const value = {
    _id: "item",
    _rev: "rev",
    _type: "settings",
    title: "Settings",
  };
  const trigger = parse(eventConfig.filter, { mode: "delta" });
  expect(
    await (
      await evaluate(trigger, { root: value, before: null, after: value })
    ).get()
  ).toBe(false);
  expect(
    await (await evaluate(parse(eventConfig.projection), { root: value })).get()
  ).toEqual({ _id: "item", _rev: "rev", _type: "settings" });
});
