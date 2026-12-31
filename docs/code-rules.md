# Code and review rules

Use this guide when writing or reviewing a change. The [workspace map](architecture.md)
identifies the owner of each feature. The tool configurations linked below are the
complete executable rule lists, including file patterns and exceptions.

## Production code

| Area | Required | Banned |
| --- | --- | --- |
| Ownership | Keep routes, headers, browser behavior and Worker integration in the app. Move a reusable contract or independently consumed domain to its owning package. | Packages importing app code, circular dependencies, cross-package relative imports and separate builds of workspace source. |
| Organization | Group by feature. Keep a constant, schema or helper next to the operation that owns it. Split when it has a separate responsibility or consumer. | Catch-all utility modules, duplicate lists of supported values, pass-through wrappers and speculative compatibility branches. |
| Names | Name functions for the action or result, flags for the question they answer and durations with units. Use a discriminated union for mutually exclusive cases. | Ambiguous boolean arguments, shadowed names, meaningless renames and several overlapping flags that encode a single decision. |
| Control flow | Use early returns for invalid inputs and exceptional cases. Keep each function within 5 parameters, 3 levels of nesting and cyclomatic complexity 20. | Nested ternaries, a lone `if` in an `else`, and extracting fragments solely to move complexity elsewhere. |
| Type safety | Use strict TypeScript, type-only imports and validated inputs. Start external JSON as `unknown`. Narrow with a schema or type guard before reading fields. | Unchecked `any`, postfix non-null assertions, casts that invent a type, chained assertions, unbound methods and unhandled union cases. |
| Async work | Await, return or explicitly schedule each promise. Handle rejection and document cancellation or work that outlives a request. | Unobserved failures, silent catches, async functions in synchronous callbacks and returning a value from a Promise executor. |
| Comments | Explain a constraint, side effect, ownership decision or non-obvious failure mode. Give public helpers a short contract where the signature leaves behavior unclear. | Commented-out code, narration of obvious syntax and lint suppressions without a specific reason. |
| UI | Prefer Astro and semantic markup. Hydrate only interactive features. Use theme tokens and shared controls. Check touch, keyboard, reduced motion and both themes. | Direct edits to generated controls, inaccessible pointer-only actions and mounting a framework for static content. |
| Boundaries | Use `@/` and `@repo/` imports. Use named imports. Keep OneDrive and Redis access in the Files server. | Wildcard imports, server modules in Files UI or contracts, tokens in public settings, logs or client bundles, and dynamic code evaluation. |

### Where to validate data

- Use Sanity TypeGen for query results and `Pick` for the fields a Studio resolver
  selects. Describe flattened paths such as `slug.current` as the value the
  resolver receives. Account for unfinished drafts. Keep simple display fallbacks
  such as `doc.title || "Untitled"` beside the label, as in
  [Sanity’s Studio example](https://github.com/sanity-io/sanity-template-nextjs-clean/blob/505b13a226afc151b24e32be48457e927812e75e/studio/sanity.config.ts).
- Use `unknown` when the shape really is unknown, such as JSON from a request
  or a caught error. Parse the input where it arrives and pass the typed value
  onward. Avoid repeating field checks or casting the input to the desired type.
- [Observatory’s picker](https://github.com/sanity-io/sanity-astro/blob/4e8a4feb85a89b63498d021b19693b8b533ca92e/apps/observatory/src/pages/api/preview/perspective.ts)
  accepts a list from Presentation. Our [preview schema](../packages/cms/server/preview-session.ts)
  handles both that list and the comma-separated URL value. Reject the whole
  selection if any release ID is invalid. Dropping an ID can change the version
  an editor sees.

### Decisions that must stay in one place

- [Request policy](../apps/web/src/server/request-policy.ts) classifies the route once.
  Files API, static assets, localized and unlocalized Files pages, preview and
  reader requests have distinct behavior. Use whole path segments and the matched
  route pattern. A file named `opengraph-image` still follows the Files policy.
  Do not duplicate path checks in header generation.
- [Reader caching](../apps/web/src/server/reader-cache.ts) is opt-in. Never share
  drafts, redirects, errors, private requests, Studio, Files or API responses.
  Preserve the no-store fallback when sync tags are missing.
- [CMS reads](../packages/cms/server/fetch.ts) share the current request scope.
  Keep GROQ in the CMS package, regenerate types and use published data for SEO.
  Pass raw slugs to `contentPath`. Never concatenate or double-encode CMS URLs.
- [Files contracts](../packages/files/contracts/responses.ts) describe what clients
  may receive. Validate responses at the fetch boundary. Keep Graph metadata,
  private URLs and storage credentials out of these contracts.

## What the tools enforce

Run `pnpm check`, `pnpm typecheck` and `pnpm test` at the root. A clean lint
run cannot establish correct behavior. Use the [browser and deployment checks](development.md#verify-changes)
for changes that affect the Worker or user interactions.

| Check | Scope and source of truth |
| --- | --- |
| Formatting | [Prettier](../.prettierrc.json) targets 100 columns, uses trailing commas where supported and sorts imports and Tailwind classes. Use `pnpm format` to format or `pnpm fix` to also apply safe lint fixes. Review the diff. |
| Lint | [Oxlint](../oxlint.config.ts) enforces the Files import restrictions, accessibility rules and type-aware checks. It extends [Cloudflare](https://github.com/cloudflare/oxlint-config) and [Landmines recommended](https://github.com/interfere-inc/landmines). Run `pnpm exec oxlint --print-config` to inspect the complete installed rules, severity, options, file overrides and exclusions. Run `pnpm lint` to see every warning. |
| Compilation | Astro checks templates and app types. TypeScript checks packages, the root test project and lint config. Oxlint uses type information and leaves compiler diagnostics to `pnpm typecheck`. |
| Workspace health | [Turbo](../turbo.json) enforces the dependency graph. [Knip](../knip.json) checks unused dependencies, exports and files, including production files consumed only by tests. |
| Dependencies | Use the pinned pnpm version, commit the lockfile and keep the [release-age policy](../pnpm-workspace.yaml). Run `pnpm install --frozen-lockfile` and `pnpm security:check`. Never bypass peer requirements to force a major upgrade. |

`pnpm lint` runs [Astro sync](https://docs.astro.build/en/reference/cli-reference/#astro-sync)
before Oxlint. On a clean checkout this creates the declarations for middleware,
assets, environment settings and integrations. Keep this step ahead of type-aware
linting, including in CI.

### Rule choices and exceptions

- Use braces on control flow. Oxlint runs Stylistic to separate control flow,
  functions and exports, add space before returns and throws, and keep related
  declarations together. Prettier collapses extra blank lines. When Oxlint
  reports remaining issues, `pnpm fix` runs a second pass before formatting.
  This handles overlapping edits such as adding braces and a blank line at
  the same position. Both passes enforce the same rules and warning cap.
- Keep side-effect imports in execution order. Prettier groups other imports by
  Node built-ins, dependencies, `@repo/`, `@/` and relative paths. Load the
  Tailwind plugin last. Its pinned build supports Astro's v1 Prettier plugin.
- Remove unused bindings. Prefix intentionally unused positional parameters
  with `_`. The app enables TypeScript's unused checks because Oxlint skips
  `.astro` files for `no-unused-vars`.
- Keep independent reasons to exit visible in guards such as
  `if (!token || !session)`. Avoid hiding both checks in a single negation.
- Oxlint requires type-only imports. Keep type import grouping, array syntax
  and numeric separators consistent with nearby code. Native `instanceof` checks are useful for DOM,
  WebGL and Error narrowing. Comments are allowed. Landmines' optional
  `no-comments`, package layout restrictions and arbitrary file quotas are disabled.
- Use one narrowly scoped exception for a tool limitation. Name the rule and
  explain why the code is safe. Unused Oxlint directives fail the check.
  The configuration lists exceptions for ambient Astro types, the JSON preset,
  decrypted unknown values and the path control-character check. Generated Sanity
  types, generated controls, upstream components and build output are excluded.
  The maintained Files adaptations remain checked.
- Test fixtures may build partial SDK objects and inspect untyped browser or
  query results. The scoped overrides relax selected unsafe-value checks and
  production style limits there. Keep promise handling and behavioral checks
  enabled. Never disable linting for the whole test tree.

## Tests

Keep unit tests with their workspace and browser flows under [tests/browser](../tests/browser).
Use the production path, representative data and assertions about observable behavior.

[Landmines recommended](https://github.com/interfere-inc/landmines#readme) includes the
following checks. Follow these rules in all test suites, including file types a
particular detector cannot inspect.

| Rule IDs | Review requirement |
| --- | --- |
| `no-conditional-expect`, `no-parameter-branch` | Put expected values in the case table and run assertions on every path. Never allow a missing assertion to count as a pass. |
| `no-flake-masking`, `no-fixed-sleep`, `no-elapsed-time-bound` | Ban retries, inflated timeouts, sleeps and assertions on real elapsed time. Use a signal or controlled clock. |
| `no-unsignaled-poll`, `no-stale-render-assertion` | Wait for the observable result. Do not poll request logs or spies, loop until a deadline or read a stale hook result after another value changes. |
| `no-test-doubles`, `strict-msw` | Exercise real implementations. Keep spies observational. Intercept external services at the network boundary and make MSW reject unmatched requests. |
| `no-cold-import-in-test`, `no-cold-start-in-test` | Load expensive modules and start services in shared setup, outside the timed test body. |
| `no-imported-mutation`, `no-shared-signal` | Never mutate imported state or share a timeout signal between cases. Pass scoped settings to the operation. |
| `no-clipboard-read-text`, `no-styling-class-assertion` | Avoid reading the host clipboard. Check visible content and accessibility state instead of asserting styling classes. |
| `no-project-max-workers` | Avoid ineffective worker limits on concurrently scheduled Vitest projects. |
| `no-silent-catch`, `no-self-container-query` | In production and tests, handle rejected promises and apply container queries to descendants of the measured container. |

Existing limited exceptions for cold imports, conditional expectations, delays
and failure masking are counted per file in [Oxlint](../oxlint.config.ts).
Test doubles in named legacy tests produce warnings with a repository cap in
[Oxlint](../oxlint.config.ts). They are errors elsewhere. Reduce the cap and
remove allowances when fixing old tests. Never increase them to land a change.

## Dependency constraints

- Keep shared React and toolchain versions in the [workspace catalog](../pnpm-workspace.yaml).
  Use [pnpm's `catalog:` protocol](https://pnpm.io/catalogs) in the consuming packages.
- The app uses TypeScript 6 while `@astrojs/check` peers on TypeScript 5 or 6.
  The rest of the workspace uses TypeScript 7. Review the checker peer range
  when upgrading.
- Upgrade EmbedPDF as a set. The document manager, viewport, rotation and zoom
  plugins require the matching 2.15.1 core. A partial major upgrade breaks the viewer.
- Sanity 7.1 still needs the [mutator patch](../patches/@sanity__mutator.patch)
  for edits arriving after a draft is removed. Recheck the
  [regression tests](../apps/web/__tests__/cms-mutations.test.ts) before dropping it.
