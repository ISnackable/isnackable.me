import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";

// Include transitive workspace dependencies, even when they live outside apps/web.
function webWorkspaces() {
  const output = execFileSync("pnpm", ["exec", "turbo", "ls", "--filter=web...", "--output=json"], {
    encoding: "utf8",
  });
  const { items, count } = JSON.parse(output).packages;

  if (
    !Array.isArray(items) ||
    items.length !== count ||
    !items.every(({ path }) => typeof path === "string" && path.length > 0) ||
    !items.some(({ name, path }) => name === "web" && path === "apps/web")
  ) {
    throw new Error("Unexpected Turbo workspace graph for web");
  }

  return items.map(({ path }) => path);
}

// A missing baseline or rewritten history calls for the full set of checks.
// Disable rename detection to consider both the deleted and added paths.
function changesSince(base) {
  if (!base || !/^[0-9a-f]{40}$/.test(base)) {
    return null;
  }

  const ancestor = spawnSync("git", ["merge-base", "--is-ancestor", base, "HEAD"]);

  if (ancestor.error) {
    throw ancestor.error;
  }

  if (ancestor.status !== 0) {
    return null;
  }

  return execFileSync("git", ["diff", "--name-only", "--no-renames", "-z", base, "HEAD", "--"], {
    encoding: "utf8",
  })
    .split("\0")
    .filter(Boolean);
}

function impact(file, workspaces) {
  if (/^(apps|packages)\//.test(file)) {
    if (!workspaces.some((dir) => file.startsWith(`${dir}/`))) {
      return "quality";
    }

    if (file.startsWith("apps/web/public/")) {
      return "release";
    }

    if (
      file.startsWith("packages/cms/functions/") ||
      file === "packages/cms/sanity.blueprint.ts" ||
      file === "packages/cms/__tests__/blueprint.test.ts"
    ) {
      return "quality";
    }

    if (/\/__tests__\/|\/vitest\.config\./.test(file)) {
      return "web";
    }

    if (file.endsWith("/.env.example") || file.endsWith("/README.md")) {
      return "quality";
    }

    return "release";
  }

  if (/^(docs|\.vscode)\/|^[^/]+\.md$/.test(file)) {
    return "quality";
  }

  if (
    [
      "LICENSE",
      ".gitignore",
      ".prettierignore",
      ".prettierrc.json",
      "knip.json",
      "oxlint.config.ts",
      "skills-lock.json",
    ].includes(file)
  ) {
    return "quality";
  }

  if (file.startsWith(".github/") || file.startsWith("tests/") || file === "playwright.config.ts") {
    return "web";
  }

  // Lockfiles, patches, root build settings and unknown inputs are release-sensitive.
  return "release";
}

export function webPlan({ event, enabled, changed, unreleased, workspaces }) {
  const deploy =
    event === "push" &&
    enabled &&
    (unreleased === null || unreleased.some((file) => impact(file, workspaces) === "release"));
  const web =
    deploy || changed === null || changed.some((file) => impact(file, workspaces) !== "quality");

  return { web, deploy };
}

export function browserSchedule({ web, pullRequestAuthor }) {
  if (!web) {
    return "skip";
  }

  return pullRequestAuthor === "dependabot[bot]" ? "after-quality" : "parallel";
}

if (import.meta.main) {
  const {
    GITHUB_EVENT_NAME: event,
    CHANGE_BASE,
    DEPLOYED_SHA,
    RELEASE_ENABLED,
    PULL_REQUEST_AUTHOR,
    GITHUB_OUTPUT,
    GITHUB_STEP_SUMMARY,
  } = process.env;
  const enabled = RELEASE_ENABLED === "true";
  const plan = webPlan({
    event,
    enabled,
    changed: changesSince(CHANGE_BASE),
    unreleased: enabled ? changesSince(DEPLOYED_SHA) : null,
    workspaces: webWorkspaces(),
  });
  const browser = browserSchedule({ web: plan.web, pullRequestAuthor: PULL_REQUEST_AUTHOR });

  appendFileSync(GITHUB_OUTPUT, `web=${plan.web}\ndeploy=${plan.deploy}\nbrowser=${browser}\n`);
  const summary = [
    "Workspace quality checks always run.",
    `Web checks: ${plan.web ? "run" : "skip"}.`,
    `Browser schedule: ${browser}.`,
    `Web release: ${plan.deploy ? "run" : "skip"}.`,
  ];

  if (enabled) {
    summary.push(`Production baseline: ${DEPLOYED_SHA || "no confirmed deployment"}.`);
  }

  appendFileSync(GITHUB_STEP_SUMMARY, summary.join(" ") + "\n");
}
