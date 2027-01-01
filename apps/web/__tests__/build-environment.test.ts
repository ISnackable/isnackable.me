import { expect, test } from "vitest";

import { validateBuildEnvironment } from "../build-environment";

const release = {
  PUBLIC_WEB_URL: "https://example.org",
  PUBLIC_SANITY_PROJECT_ID: "fixture",
  PUBLIC_SANITY_DATASET: "production",
  ASTRO_KEY: Buffer.alloc(32).toString("base64"),
};

test("the build requires no runtime bindings or optional telemetry", () => {
  expect(() => validateBuildEnvironment(release)).not.toThrow();
});

test("the Worker can target a different public dataset", () => {
  expect(() =>
    validateBuildEnvironment({
      ...release,
      PUBLIC_SANITY_DATASET: "site_v2-test",
    }),
  ).not.toThrow();
});

test.each([undefined, "", "*", "project.name", "a".repeat(65)])(
  "rejects an invalid dataset %s",
  (dataset) => {
    expect(() => validateBuildEnvironment({ ...release, PUBLIC_SANITY_DATASET: dataset })).toThrow(
      "PUBLIC_SANITY_DATASET",
    );
  },
);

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
  expect(() => validateBuildEnvironment({ ...release, PUBLIC_WEB_URL: origin })).toThrow(
    "PUBLIC_WEB_URL",
  );
});

test("preflight names every missing setting without disclosing its value", () => {
  expect(() =>
    validateBuildEnvironment({
      ...release,
      PUBLIC_SANITY_PROJECT_ID: "",
      PUBLIC_SANITY_DATASET: "*",
      ASTRO_KEY: "never display this value",
    }),
  ).toThrow(
    new Error(
      "Invalid production configuration: PUBLIC_SANITY_PROJECT_ID, PUBLIC_SANITY_DATASET, ASTRO_KEY. See docs/development.md.",
    ),
  );
});
