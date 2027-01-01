import assert from "node:assert/strict";
import test from "node:test";

import { browserSchedule, webPlan } from "./web-changes.mjs";

const workspaces = ["apps/web", "packages/cms", "packages/shared"];
const quality = { web: false, deploy: false };
const checks = { web: true, deploy: false };
const release = { web: true, deploy: true };

for (const [name, web, pullRequestAuthor, expected] of [
  ["Dependabot PR", true, "dependabot[bot]", "after-quality"],
  ["regular PR", true, "contributor", "parallel"],
  ["other bot PR", true, "renovate[bot]", "parallel"],
  ["push or manual run", true, "", "parallel"],
  ["docs-only PR", false, "contributor", "skip"],
  ["quality-only Dependabot PR", false, "dependabot[bot]", "skip"],
]) {
  await test(`browser schedule for ${name}`, () => {
    assert.equal(browserSchedule({ web, pullRequestAuthor }), expected);
  });
}

for (const [path, expected] of [
  ["README.md", quality],
  ["docs/development.md", quality],
  ["packages/cms/sanity.blueprint.ts", quality],
  ["packages/cms/functions/auto-tag/index.ts", quality],
  ["packages/cms/functions/invalidate-sync-tags/index.ts", quality],
  ["packages/cms/functions/auto-tag/__tests__/handler.test.ts", quality],
  ["packages/cms/__tests__/blueprint.test.ts", quality],
  ["packages/cms/env.ts", release],
  ["packages/cms/sync-tags.ts", release],
  ["packages/unrelated/src/index.ts", quality],
  ["apps/unrelated/src/index.ts", quality],
  ["apps/web/.env.example", quality],
  ["tests/browser/smoke.spec.ts", checks],
  ["packages/shared/__tests__/unit.test.ts", checks],
  ["apps/web/__tests__/fixtures/cms-modules.ts", checks],
  ["apps/web/vitest.config.mts", checks],
  [".github/workflows/quality.yml", checks],
  ["apps/web/src/pages/index.astro", release],
  ["apps/web/public/README.md", release],
  ["apps/web/cloudflare.config.ts", release],
  ["packages/cms/schemas/post.ts", release],
  ["packages/shared/src/messages.ts", release],
  ["pnpm-lock.yaml", release],
  ["pnpm-workspace.yaml", release],
  ["patches/change.patch", release],
  ["unknown-build-input", release],
]) {
  await test(`push changing ${path}`, () => {
    assert.deepEqual(
      webPlan({
        event: "push",
        enabled: true,
        changed: [path],
        unreleased: [path],
        workspaces,
      }),
      expected,
    );
  });
}

const docs = "docs/development.md";
const source = "apps/web/src/pages/index.astro";

for (const [name, event, changed, unreleased, expected] of [
  ["web pull request", "pull_request", [docs, source], null, checks],
  ["docs pull request", "pull_request", [docs], null, quality],
  ["missing PR history", "pull_request", null, null, checks],
  ["manual verification", "workflow_dispatch", null, null, checks],
  ["first or unconfirmed deployment", "push", [docs], null, release],
  ["missed web release", "push", [docs], [source, docs], release],
  ["old test changes do not repeat", "push", [docs], ["tests/fixture.ts", docs], quality],
  ["reverted before publishing", "push", [source], [], checks],
  ["mixed test and source changes", "push", ["tests/test.ts", source], [source], release],
]) {
  await test(name, () => {
    assert.deepEqual(webPlan({ event, enabled: true, changed, unreleased, workspaces }), expected);
  });
}

await test("a fork without deployment configuration only runs checks", () => {
  assert.deepEqual(
    webPlan({
      event: "push",
      enabled: false,
      changed: [source],
      unreleased: null,
      workspaces,
    }),
    checks,
  );
});
