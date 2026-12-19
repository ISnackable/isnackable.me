import { expect, test } from "vitest";
import { validateRelease } from "../scripts/release-check";

const release = {
  PUBLIC_WEB_URL: "https://example.org",
  PUBLIC_SANITY_PROJECT_ID: "fixture",
  PUBLIC_SANITY_DATASET: "production",
  ASTRO_KEY: Buffer.alloc(32).toString("base64"),
  GISCUS_REPO: "owner/repo",
  GISCUS_REPO_ID: "repo-id",
  GISCUS_CATEGORY: "Comments",
  GISCUS_CATEGORY_ID: "category-id",
};

test("a production release can omit optional telemetry and Arcjet", () => {
  expect(() => validateRelease(release)).not.toThrow();
});

test.each([
  undefined,
  "relative",
  "http://localhost:3001",
  "https://studio.localhost",
  "https://127.0.0.1",
  "https://[::1]",
  "https://user:secret@example.org",
  "https://example.org/path",
  "https://example.org/?q=value",
  "https://example.org/#section",
])("rejects invalid production origin %s", (origin) => {
  expect(() => validateRelease({ ...release, PUBLIC_WEB_URL: origin })).toThrow(
    "PUBLIC_WEB_URL"
  );
});

test("preflight names every missing setting without disclosing its value", () => {
  expect(() =>
    validateRelease({
      ...release,
      PUBLIC_SANITY_PROJECT_ID: "",
      PUBLIC_SANITY_DATASET: "wrong",
      ASTRO_KEY: "never display this value",
      GISCUS_CATEGORY_ID: undefined,
    })
  ).toThrow(
    new Error(
      "Invalid production configuration: PUBLIC_SANITY_PROJECT_ID, PUBLIC_SANITY_DATASET, ASTRO_KEY, GISCUS_*. See docs/development.md."
    )
  );
});
