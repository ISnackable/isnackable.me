# Build and deploy the Worker

Start with the [local setup](../README.md#run-locally). Run local commands from
the repository root unless a step specifies a different directory.

## Verify changes

```sh
pnpm check
pnpm security:check
pnpm typecheck
pnpm test
pnpm build
pnpm --filter web exec cf deploy --dry-run --prebuilt
pnpm --filter web start
```

`pnpm check` covers formatting, linting, package boundaries and unused code.
See [package ownership](architecture.md) and [the code rules](code-rules.md).
After changing Sanity schemas or GROQ projections, run
`pnpm --filter @repo/cms typegen` and commit the updated types.

The Worker build does not need a browser. For browser tests, run
`pnpm build:browser`, then `pnpm test:browser`. Install [Playwright's browsers](https://playwright.dev/docs/browsers)
with `pnpm exec playwright install chromium webkit` before the first test or
after upgrading Playwright. For an explicit local Chromium binary, set
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.

The [browser workflow](../.github/workflows/browser.yml) uses the
[Playwright image](https://playwright.dev/docs/docker#image-tags) with browsers
and system dependencies preinstalled. When upgrading Playwright, match the
Noble image tag to the resolved `@playwright/test` version in `pnpm-lock.yaml`
and update its manifest digest in the same change.

The [test build](../tests/fixtures/browser-servers.mjs) sets the local Worker
origin on port 3101 and enables live invalidation. Only Playwright's isolated
folder and badge tests [bundle browser fixtures](../apps/web/__tests__/bundle-browser.ts)
in memory. The [verification jobs](../.github/workflows/verify-and-deploy-web.yml)
run without production secrets. Forks can run workspace quality checks without
configuration. For web checks, set the `PUBLIC_SANITY_PROJECT_ID` and
`PUBLIC_SANITY_DATASET` repository variables to your own project and a public
dataset with published content. The local Worker reads public content and
uses fixtures for private operations.
The dry run uses `https://example.org` when `PUBLIC_WEB_URL` is unset.
Production requires [explicit configuration](#production-configuration).

## Astro and Sanity

The site follows the [Observatory reference](https://github.com/sanity-io/sanity-astro/blob/main/apps/observatory/README.md)
with one Cloudflare Worker serving Astro and Studio. The
[`@sanity/astro` integration](../apps/web/astro.config.mjs) provides the
published client, Studio mount, image service and Visual Editing components.
The public dataset needs no read token. The server adds credentials only for
preview requests.

- Define GROQ with `defineQuery` in [queries](../packages/cms/queries).
  Reuse document selectors across pages, share images and the sitemap. The
  [CLI](../packages/cms/sanity.cli.ts) scans these queries and Studio validation
  helpers. Set the public project ID and dataset in `packages/cms/.env.local`
  before running TypeGen. Check its output for extraction errors.
- Put reader functions in [data](../packages/cms/data) and call
  [`sanityFetch`](../packages/cms/server/fetch.ts) with a generated query. It shares
  identical reads within a request and collects dependencies for both the
  cache and live updates. Finish these reads in page frontmatter.
- Render images with [SanityImage](../apps/web/src/components/SanityImage.astro).
  Pass the projected image with crop, hotspot and asset metadata so Sanity
  can generate responsive sizes. Share cards use separate, fixed-size images.
  Fonts are self-hosted and link prefetching is opt-in. On published reader
  pages, Astro prefetches visible Home, Blog and Projects links in the header.
  Article and project cards prefetch on hover or focus. Files and preview
  pages stay out of prefetching.
- Render Portable Text through [RichText](../apps/web/src/components/content/RichText.astro)
  so articles and modules share heading anchors and link handling. When adding
  a Studio code language, check the [server highlighter](../apps/web/src/components/content/highlight.ts).
  `@pierre/highlights` renders complete code blocks with its precompiled Worker
  lexers. [CodeBlock](../apps/web/src/components/content/CodeBlock.astro) supplies
  the light and dark colors through CSS variables. Unrecognized languages render
  as escaped plain text.

## Studio and preview

Allow the exact local or production origin with credentials in Sanity's CORS
settings. Set `SANITY_API_READ_TOKEN` to a Viewer token on the server. Sign in
at `/studio` and open Presentation. Studio shares the reader's origin.

1. Presentation starts at `/preview/en`. The [enable endpoint](../apps/web/src/pages/preview/enable.ts)
   validates Sanity's preview URL secret. It sets a signed, HTTP-only session
   cookie for four hours, scoped to `/preview`.
2. Edit a draft and switch between drafts, published content and release
   perspectives. The same-origin `POST /preview/perspective` requires the
   session and preserves its original expiry. Reader links stay in preview.
   Full page loads keep the editing overlays attached to the current document.
3. Open the public URL in another tab and confirm that the change stays
   private. **Exit preview** clears the session. An expired or invalid session
   redirects to the corresponding public page.

Only localized reader pages support preview. Files, APIs and share images
stay outside it. Preview responses are private and marked `noindex`. Canonical
URLs and SEO fields use the published perspective. Preview omits JSON-LD,
analytics, discussions and public live updates.

Create English home, blog and project index pages from their Studio singletons
(`page-home-en`, `page-blog-en`, `page-projects-en`). Site settings use the
singleton `settings`. Use the translation plugin to link translated pages.
Legal documents require a language. The footer links to English pages when
the selected language has no valid legal links.

## Deploy to Cloudflare Workers

[CI/CD](../.github/workflows/verify-and-deploy-web.yml) is the entry point for the web app.
Pull requests and pushes to `main` run checks based on the files that changed.
**Run workflow** runs full verification without deploying. Only a push to
`main` in a repository with `WEB_DEPLOYMENTS_ENABLED=true` can release.
The [Sanity Blueprint](#deploy-the-sanity-blueprint-manually) is deployed manually.

### Which jobs run

The [change detector](../.github/scripts/web-changes.mjs) uses
`pnpm exec turbo ls --filter=web... --output=json` to find the web app and
its transitive workspace dependencies. Keep workspace dependencies declared
in each package. Mixed changes run the union of the required checks.

| Change | Workspace quality | Web checks | Production release |
| --- | --- | --- | --- |
| Root Markdown, `docs/`, formatting settings, unrelated workspaces | Yes | Skip | Skip |
| Sanity Blueprint, Function source or their tests only | Yes | Skip | Skip |
| Web tests, fixtures, Playwright, Vitest or CI files only | Yes | Yes | Skip |
| Web source, public assets, Studio or a web dependency | Yes | Yes | Yes |
| Root package settings, lockfile, patches or unknown root inputs | Yes | Yes | Yes |

The table assumes production was current before the push. The plan in the
Actions run summary uses two comparisons.

- **Checks** compare the checked-out commit with the PR base or the previous
  push SHA. A missing base triggers full verification. A rename checks both
  the old and new paths.
- **Releases** compare the checked-out commit with the latest successful
  [GitHub deployment](https://docs.github.com/en/rest/deployments/deployments#list-deployments)
  for `cloudflare-production`. The first release, a latest deployment without
  confirmed success or unavailable Git history triggers a full release.
  A GitHub API error fails the check. A pending web change still gets tested
  and released on a later documentation-only push. A previous test-only edit
  does not keep triggering Playwright.

Run `node --test .github/scripts/web-changes.test.mjs` when changing the rules.

### Verification and release order

1. [Quality](../.github/workflows/quality.yml) checks the CI scripts, audits
   dependencies and runs formatting, lint, boundaries, type checks and unit
   tests. Web changes also require fresh Sanity types and a Worker dry run
   with a temporary Astro key.
2. When web checks are required, [browser tests](../.github/workflows/browser.yml)
   run alongside quality except on PRs authored by `dependabot[bot]`.
   Those PRs start the same browser jobs only after quality passes, even when
   a person reruns the checks. For each device, the badge suite runs separately
   so software WebGL does not compete with other tests for CPU time.
   Both jobs use the device's Chromium and WebKit project filters. Only the
   site job runs the second pass for configured comments.
3. **verify** is the required check. It requires a successful change plan and
   quality job. The selected browser workflow must succeed and the other must
   be skipped. Both may be skipped only when the plan excludes web checks and
   deployment.
4. For a release, **schema** extracts the Studio manifest on a fresh runner.
   The [sync script](../.github/scripts/sync-schema.sh) verifies the manifest
   project and dataset against the repository variables. It reads the live
   `_.schemas.default` document and runs `pnpm --filter @repo/cms run deploy:schema`
   only when the stored schema differs. A write must match on readback.
   A missing schema, failed read, failed write or mismatch blocks the Worker.
5. After the schema job succeeds, [deploy-worker.yml](../.github/workflows/deploy-worker.yml)
   receives the app directory, GitHub environment and public origin. In
   `apps/web` it runs the [app's scripts](../apps/web/package.json)
   `pnpm run worker:build` and `pnpm run worker:deploy --dry-run`. It then
   uploads that same prebuilt output with the commit SHA in the message.
   The [pinned Cloudflare CLI](https://developers.cloudflare.com/cf/ci/) runs
   on a separate runner from Sanity. Verification builds stay on their own runners.

The self-hosted Studio at `/studio` ships with the Worker.
[Deploying the schema](https://www.sanity.io/docs/apis-and-sdks/schema-deployment)
publishes metadata for Sanity tools. Functions, hosted Studio deployment and
content migration are separate operations. The comparison includes schema
inputs from plugins, locales and shared packages. A production release can
restore a manually changed schema. Check the manifest format on CLI upgrades.
For a new dataset, confirm the CLI project and dataset, then run
`pnpm --filter @repo/cms run deploy:schema` once before enabling deployments.

### Actions and caching

The repository's [Allow actions created by GitHub](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository)
setting covers all three actions. `actions/checkout`, `actions/setup-node` and
`actions/upload-artifact` are pinned to full commit SHAs. [Dependabot](../.github/dependabot.yml)
checks for updates. The [local setup action](../.github/actions/setup-workspace/action.yml)
installs Node and dependencies after checkout. The change detector has read
access to GitHub deployments. No third-party action or repository write access
is required.

In the [previous single-job run](https://github.com/ISnackable/isnackable.me/actions/runs/52494800550/job/162401692288),
installing dependencies took 10 seconds and Playwright took almost seven minutes.
The matrix trades extra runner minutes for parallel browser tests. Each job
installs from the frozen lockfile. Avoid sharing [pnpm stores](https://pnpm.io/continuous-integration)
between verification and release jobs. [Browser caches](https://playwright.dev/docs/ci#caching-browsers)
still require the Linux system packages. Production bundles include build-specific
settings and stay on the runner that deploys them. Reader cache TTLs are
[configured separately](#publishing-and-cache-invalidation).

### Production configuration

Set repository variables under **GitHub → Settings → Secrets and variables
→ Actions → Variables**. Leave deployments disabled until cutover.

| Repository variable | Value |
| --- | --- |
| `PUBLIC_WEB_URL` | Canonical HTTPS origin for this deployment, e.g. `https://isnackable.me`. Use your own domain on a fork. |
| `PUBLIC_SANITY_PROJECT_ID` | Your Sanity project ID. |
| `PUBLIC_SANITY_DATASET` | A public dataset with published content, e.g. `production`. Set it before opening a web PR. Web checks, schema synchronization, Studio and the Worker use this value. |
| `WEB_DEPLOYMENTS_ENABLED` | Only `true` enables production on pushes to `main`. Unset by default. |

Review the Worker name in [cloudflare.config.ts](../apps/web/cloudflare.config.ts)
and the target account before enabling deployments on a fork.
Create [GitHub environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)
under **Settings → Environments**. Restrict both to deployments from the `main`
branch and keep their secrets out of repository-wide settings.

| GitHub environment | Kind | Names and values |
| --- | --- | --- |
| `sanity-production` | Secret | `SANITY_AUTH_TOKEN` from a [project deploy token](https://www.sanity.io/docs/apis-and-sdks/schema-deployment) with the `deployStudio` grant |
| `cloudflare-production` | Secrets | `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`. Create a [dedicated deploy token](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) scoped to the correct account and required permissions. Start from Edit Cloudflare Workers. |
| `cloudflare-production` | Secret | `ASTRO_KEY`, the same [stable key](https://docs.astro.build/en/guides/server-islands/) as the current production build. Retrieve it from your secret manager. For a new site generate one with `pnpm --filter web exec astro create-key`. |
| `cloudflare-production` | Variables | Copy `PUBLIC_SANITY_LIVE_WAIT_FOR_FUNCTION`, `PUBLIC_GA_MEASUREMENT_ID` and `PUBLIC_SENTRY_DSN` if configured. Live waiting defaults to `false` until [purges are verified](#roll-out-on-the-short-ttls). |

The [caller](../.github/workflows/verify-and-deploy-web.yml) must
[pass all three Worker secrets by name](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows#using-inputs-and-secrets-in-a-reusable-workflow)
even though the [deploy job](../.github/workflows/deploy-worker.yml) selects
`cloudflare-production`. Keep the values in that environment. The build step
receives `ASTRO_KEY`, the upload step receives the Cloudflare account ID and API
token, and only the schema synchronization step receives `SANITY_AUTH_TOKEN`.

The workflow sets `WORKERS_CI=1` explicitly for [build validation](../apps/web/build-environment.ts)
and installs the repository's pinned pnpm on Node 24. Changes to build variables
take effect on a fresh production build. The badge portrait and Studio need
the exact site origin in [Sanity CORS](https://www.sanity.io/docs/content-lake/cors).
Allow credentials for the Studio origin.

### Move the existing Worker to Actions

1. Record the current Worker version, custom domain, settings and rollback path.
   Check the stored build settings against the table above. Preserve the current
   Worker, domain, [runtime settings](#worker-runtime-settings) and secrets.
   `cf deploy --prebuilt` sends 100% of traffic to the new version and replaces
   any active traffic split. Configure both GitHub environments
   before merging the workflow. Make sure no other workflow or deploy hook publishes.
2. Keep native preview builds off. Open a pull request for the workflow and
   confirm `verify` passes and the production jobs are skipped.
   [Protect main](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
   by requiring a pull request and the `verify` status check from GitHub Actions.
   Remove any required Workers Builds check before disconnecting it.
3. Pause merges and let any running native builds finish. In **Cloudflare →
   Workers & Pages → isnackable → Settings → Builds**, select
   [Disconnect](https://developers.cloudflare.com/workers/ci-cd/builds/#disconnecting-builds)
   for this Worker. Check that no queued or active native deploy remains.
   Disconnecting this repository trigger does not require deleting the Worker,
   removing the domain, or uninstalling the GitHub app.
4. Set the repository variable `WEB_DEPLOYMENTS_ENABLED=true`, then merge the
   reviewed change. The first eligible push establishes the deployment baseline.
   Check the plan, the schema job summary and the active Worker version and commit
   in Cloudflare. Smoke-test the custom domain. Retire the former build token
   after checking whether anything else still uses it.

### Worker runtime settings

Set the following under **Settings → Variables and Secrets** on the deployed
Worker. Use **Secret** for each dashboard-managed value. The [Cloudflare CLI
migration guide](https://developers.cloudflare.com/cf/wrangler/migrate/) identifies
`keep_vars` as unsupported. Plain-text settings can be replaced on deploy.
Build values do not automatically become Worker bindings.

| Runtime settings | Purpose |
| --- | --- |
| `GISCUS_REPO`, `GISCUS_REPO_ID`, `GISCUS_CATEGORY`, `GISCUS_CATEGORY_ID` | Optional comments. Enable Discussions and install [Giscus](https://giscus.app/) on the public repository. No GitHub token is needed. |
| `SANITY_API_READ_TOKEN` | Sanity Viewer token for Presentation. Public reads use the public dataset. |
| `FILES_BASE_DIRECTORY`, `FILES_CLIENT_ID`, `FILES_CLIENT_SECRET`, `FILES_SIGNING_SECRET`, `KV_REST_API_URL`, `KV_REST_API_TOKEN` | [Files setup and owner connection](files.md). Reuse the signing secret for an existing encrypted connection. Add `FILES_TENANT_ID` for a work account and `FILES_CONTENT_HOSTS` only when needed. |
| `READER_CACHE_TTL` | Leave unset or use `short` initially |
| `SANITY_REVALIDATE_SECRET` | Add when configuring the Sanity Function below |

Keep runtime credentials out of the build and GitHub. The
[environment example](../apps/web/.env.example) lists the variable names.
Save and deploy the runtime settings before testing authenticated features.

### Configure Cloudflare request filtering

Configure these controls on the **isnackable.me** zone before rolling out the
Worker. Deploying the Worker does not create zone rules. The Worker supplies
Nosecone response headers, validates Files requests and checks Sanity signatures.
It does not classify bots or enforce a per-client request limit.

**The rules below do not recreate the previous crawler allowlists.**
Search crawlers and monitors could read published pages, while Files allowed
a narrower set of link preview bots. [Shared files are public](files.md).
Automated downloads below the rate limit can still succeed. Decide whether
that is acceptable before deploying.

1. **Check managed protection.** Select the domain in Cloudflare.
   [Cloudflare deploys the Free Managed Ruleset by default on Free](https://developers.cloudflare.com/waf/get-started/).
   On a paid zone, open **Security → Settings**, filter by **Web application
   exploits** and check **Cloudflare managed ruleset**. If it is off, enable
   it with the default actions. Preserve existing overrides and review exceptions.
2. **Limit Files traffic.** Open **Security → Security rules** and choose
   [Create rule → Rate limiting rules](https://developers.cloudflare.com/waf/rate-limiting-rules/create-zone-dashboard/).
   Match **URI Path starts with** `/api/files/` and count by IP. On plans
   supporting a host condition, also match `isnackable.me`. Otherwise the path
   rule applies across the zone. [Free supports one rate limiting rule](https://developers.cloudflare.com/waf/rate-limiting-rules/#availability)
   with a 10-second window and a 10-second block. Start with a draft. Measure a large folder
   load, thumbnails, media seeking and a multi-file ZIP download. Set the
   threshold above the largest legitimate burst for the selected period,
   allowing for shared IPs. Use **Block** for the shortest suitable duration
   and keep the [HTTP 429 response](https://developers.cloudflare.com/waf/rate-limiting-rules/parameters/)
   so the Files browser can show the retry message.
   Avoid [HTML challenges](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/challenge-pages/)
   on APIs and webhooks. Test normal downloads after deploying the rule.
3. **Review bot controls separately.** Leave [Bot Fight Mode](https://developers.cloudflare.com/bots/get-started/bot-fight-mode/)
   off initially. It covers the whole domain and cannot make per-route
   exceptions. If using [Super Bot Fight Mode](https://developers.cloudflare.com/bots/get-started/super-bot-fight-mode/),
   check [verified bot categories](https://developers.cloudflare.com/bots/concepts/bot/verified-bots/)
   for search, monitoring and link previews. If a legitimate integration is
   blocked, narrow the exception by host, exact path and method. The
   [Skip option](https://developers.cloudflare.com/waf/custom-rules/skip/options/)
   **All Super Bot Fight Mode rules** skips that entire phase for matching
   requests. Leave managed rules and rate limiting enabled.
4. **Verify the rollout.** After each change, test the locale redirect,
   `/files`, a localized folder, a download, `/files-static/opengraph-image`,
   Studio, preview and a signed publish. An unknown path such as
   `/example.php` should return the standalone 404 without contacting Sanity.
   Review [Security Events](https://developers.cloudflare.com/waf/analytics/security-events/)
   by rule and path. Compare **Workers & Pages → isnackable → Metrics** for
   CPU time P99, errors by outcome and invocations before and after rollout.
   If legitimate requests fail, disable the matching new rule and retest.
   Keep credentials required by the previous Worker version valid through
   the rollback window. Once that version is retired, remove its unused
   [Worker secret](https://developers.cloudflare.com/workers/configuration/secrets/#delete-secrets-from-your-project)
   and revoke the provider key if nothing else uses it.

### Verify and recover a release

Use the [custom domain](https://isnackable.me/). The [Worker config](../apps/web/cloudflare.config.ts)
disables workers.dev and preview URLs. Check locale redirects, `/en`, `/ja`,
`/zh`, a post and its share image, résumé downloads, Files, comments,
[Studio Presentation](#studio-and-preview) and the [deployed cache](#verify-the-deployed-cache).
Inspect CPU usage and errors on cold requests. A content publication uses the
cache policy below and needs no code deployment.

- For a browser failure, download the affected device's `playwright-<device>-<attempt>`
  artifact from the run within five days. Unzip it and run
  `pnpm exec playwright show-trace <path-to-trace.zip>` on the retained trace.
- Open the run in GitHub Actions and choose [Re-run failed jobs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs).
  A failed schema job and its dependent Worker job rerun without repeating a
  successful verification job. A failed Worker job rebuilds and retries only
  that job. If a write succeeded but the readback failed, the retry compares
  again before writing.
- If the deploy job reports a missing secret, check both the environment and
  the caller's secret mapping. A retry uses the original commit. For workflow
  fixes, merge the correction and use the new `main` run.
- Main pushes share a web concurrency group from change detection through
  the Worker upload. A newer push can replace a pending run. Active releases
  are never auto-canceled. Both
  production jobs reject stale retries by checking the current tip of `main`.
  If a run is superseded, use the latest main run. Avoid re-running old commits.
- If the Worker build fails after a schema update, the previous site stays live.
  For an interrupted upload, check the active version in Cloudflare before retrying.
  GitHub deployment history cannot detect manual changes made in Cloudflare.
  A [Worker rollback](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)
  leaves Sanity unchanged. Fix forward or revert the corresponding commit by PR.
  For a field rename or removal, plan an explicit [content migration](https://www.sanity.io/docs/content-lake/schema-validation-and-the-content-lake).
  Deploying a schema does not populate fields on existing documents. Test data
  changes against the current site before switching the code that consumes them.

## Publishing and cache invalidation

[Astro’s experimental Cloudflare provider](https://docs.astro.build/en/guides/caching/#cloudflare)
enables [Workers Cache](https://developers.cloudflare.com/workers/cache/) on the
existing Worker. Keep the default per-version cache isolation. Each deployment
starts cold. A hit skips Worker code, including request middleware.
Cloudflare counts hits and static asset requests toward Workers request usage
while this feature is enabled. Hits save CPU and Sanity reads.

The [reader policy](../apps/web/src/server/reader-cache.ts) applies only to
successful localized GETs without a query string, authorization, or cookies
other than the matching locale. Anonymous and locale-cookie variants use
`Vary: Cookie`. Browsers receive `Cache-Control: no-cache`. The header script
remembers the language on a localized visit. Without JavaScript, direct links
still work and unlocalized routes use the existing preference or browser language.
Files keeps its server-side locale cookie. Studio, previews, redirects, errors,
Files, APIs and server islands stay outside this policy.

| Resource | Default edge TTL | Extended edge TTL | Stale while revalidating |
| --- | --- | --- | --- |
| Home, blog and project lists, résumé, legal pages | 60 seconds | 1 hour | 30 seconds |
| Articles and project details | 60 seconds | 24 hours | 30 seconds |
| Localized share images | 1 hour | 24 hours | 60 seconds |

Each cached response carries the union of its published queries’ [Sanity sync tags](https://www.sanity.io/docs/content-lake/sync-tags),
including settings, footer links and SEO from `getReaderPage`. Astro can send
headers before nested components finish.
A failed query or missing tags prevents shared caching. Published queries use
`cacheMode: "noStale"` on the API CDN. Preview sessions use the authenticated API
and stay private, including when viewing the published perspective.

Published pages with complete tags subscribe anonymously to the
[Live Content API](https://www.sanity.io/docs/content-lake/live-content-api).
A matching event offers the reader a refresh. With the default build setting
`PUBLIC_SANITY_LIVE_WAIT_FOR_FUNCTION=false`, an event can arrive before the
cache purge. Leave this setting off until the Function can release events.

### Deploy the Sanity Blueprint manually

GitHub Actions runs the Function tests. Deploy the [Blueprint](../packages/cms/sanity.blueprint.ts)
from your local checkout when you change a Function, its bundled dependencies,
its trigger or its target dataset. Publishing content and routine Worker releases
need no Blueprint deployment.

1. After verification passes, use a shell authenticated with Sanity. Match
   both public values to the intended Worker build and select the existing
   stack. The stack ID is local to this shell.

   ```sh
   export PUBLIC_SANITY_PROJECT_ID="<project ID>"
   export PUBLIC_SANITY_DATASET="<dataset name>"
   export SANITY_PROJECT_ID="$PUBLIC_SANITY_PROJECT_ID"
   pnpm --filter @repo/cms exec sanity blueprints stacks --project-id "$SANITY_PROJECT_ID"
   export SANITY_BLUEPRINT_STACK_ID="<existing stack ID>"
   pnpm --filter @repo/cms exec sanity blueprints plan
   ```

2. Review the plan before deploying. Both `auto-tag` and `invalidate-sync-tags`
   subscribe only to `<projectId>.<dataset>`. Check the project, dataset,
   Function sources and triggers. Investigate unexpected additions or removals.
   `auto-tag` can spend AI credits and edit published posts and projects.
   Sanity allows one [sync tag Function](https://www.sanity.io/docs/functions/sync-tag-function-quickstart)
   per dataset.
3. Deploy from the same checkout and shell, then check the stack status.

   ```sh
   pnpm --filter @repo/cms run deploy:blueprint
   pnpm --filter @repo/cms exec sanity blueprints info
   ```

   The [installer flag](https://www.sanity.io/docs/blueprints/project-layout-and-monorepos)
   in the package script accounts for the lockfile at the repository root.
   If the CLI loses contact, check the stack status before retrying.

GitHub Actions can publish the Worker as soon as verification and schema
synchronization pass. If a web change depends on a Function update, deploy
and verify the compatible Function before merging that web change. If the
Function also needs new schema fields, release those additions first.

Changing a GitHub variable alone does not trigger a release. When switching
datasets, prepare the schema and published content, keep cache TTLs short,
and coordinate a fresh Worker build with a manual Blueprint deployment.
[Verify publishing and invalidation](#verify-the-deployed-cache) before extending TTLs.

### Roll out on the short TTLs

1. Keep the Worker variable `READER_CACHE_TTL=short` or leave it unset.
   Deploy the Worker, disable any old document webhook targeting this endpoint
   and remove its obsolete secret. Generate a fresh 32-byte secret with
   `openssl rand -hex 32` and keep it in a secret manager. Set
   `SANITY_REVALIDATE_SECRET` as a Worker secret. Never put it in a public
   variable, the Blueprint, or a build artifact.
2. Check [Functions availability and usage](https://www.sanity.io/docs/functions/functions-introduction)
   and [deploy the Blueprint manually](#deploy-the-sanity-blueprint-manually)
   for the same project and dataset as the Worker. Keep the shell open for
   the Function settings.
3. Set the [deployed Function variables](https://www.sanity.io/docs/functions/function-env-vars)
   using the same secret from your secret manager. In a private shell with
   command tracing disabled, set `SANITY_REVALIDATE_SECRET` and set
   `PUBLIC_WEB_URL` to the canonical HTTPS origin.

   ```sh
   pnpm --filter @repo/cms exec sanity functions env add invalidate-sync-tags SANITY_REVALIDATE_URL "${PUBLIC_WEB_URL%/}/api/sanity/revalidate"
   pnpm --filter @repo/cms exec sanity functions env add invalidate-sync-tags SANITY_REVALIDATE_SECRET "$SANITY_REVALIDATE_SECRET"
   ```

4. Verify the live behavior below, including the Function's `done()` callback.
   Set `PUBLIC_SANITY_LIVE_WAIT_FOR_FUNCTION=true` at build time and redeploy
   to hold live events until the Function completes. Check that refreshing an
   open page after a publication shows the change. Only then set the Worker
   runtime variable `READER_CACHE_TTL=extended`. Without the signing secret
   the Worker always uses short TTLs. To roll back, restore `short`, turn off
   the wait setting and deploy a fresh build to isolate old cache entries.

### Verify the deployed cache

Use two ordinary GETs for the same canonical URL without cookies. Check
`Cf-Cache-Status` for a hit on the second request. Repeat with the matching
locale cookie and for a localized share image. Cloudflare strips cache tags
before delivering the response. The local Miniflare tests check response headers.
The installed Miniflare runtime lacks `cache.purge()`, so a valid signed
request returns 503 there. Verify successful purges on Cloudflare.

```sh
curl -sS -D - -o /dev/null "${PUBLIC_WEB_URL%/}/en/blog"
curl -sS -D - -o /dev/null "${PUBLIC_WEB_URL%/}/en/blog"
```

Warm the relevant paths before each controlled publication. Verify fresh HTML,
metadata and cards **before their previous TTLs expire**, then confirm another hit.

- Create a post and check the homepage previews and listing. Edit an author
  and translation relationships and check the affected articles and alternates.
- Rename a slug, then unpublish or delete a test entry. Check the old page and
  card return 404. Check a listing and a separate, unrelated card as controls.
- Update a legal title and check shared footer links. Update site settings
  and check pages and cards. Sync tags can cover a whole document type or
  dataset, so some other entries can legitimately refresh too.
- Verify Studio and Files bypass the reader cache. Check both preview
  perspectives return `private, no-store` after warming public variants.

The Function deduplicates tags and signs each batch of up to 100 tags and
16 KiB. The Worker accepts only a signed `{ "syncTags": ["s1:example"] }`
body within five minutes. HTTP 204 confirms [purge acceptance](https://developers.cloudflare.com/workers/cache/purge/).
Allow for global propagation before checking the new content. HTTP 401 means
authentication failed, 400 indicates a bad signed payload, and 503 indicates
missing configuration or a failed purge. Check Worker logs for `sanity.purge`
and Function logs for `sanity.revalidate` and `sanity.done`. The Function
retries transient failures after 12 and 24 seconds within its time budget and
calls Sanity's completion callback even on failure. Workers Cache uses the
[Free purge limits](https://developers.cloudflare.com/cache/how-to/purge-cache/#availability-and-limits)
on every plan. A missed purge can leave content stale through its TTL and
revalidation window. Monitor failed purges, hit rate, CPU, daily requests,
and Sanity API and Function usage.
