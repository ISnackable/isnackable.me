# Development and deployment

## Local setup

Use Node.js 24.15 or later in the 24.x line, or another version supported by
`engines.node`. Run these commands from the repository root.

```sh
npm install --global pnpm@12.21.0
pnpm install --frozen-lockfile
cp apps/web/.env.example apps/web/.env.local
cp packages/cms/.env.example packages/cms/.env.local
```

Use the same public `production` dataset for local development and the deployed site.
Set `PUBLIC_SANITY_PROJECT_ID` and `PUBLIC_SANITY_DATASET` in both copies.
Studio edits here affect the real dataset. Use drafts to test changes.
The CMS copy is for Sanity CLI commands. Set `PUBLIC_WEB_URL` in the web copy
to `http://localhost:3001` for local work. Add that exact origin with
credentials enabled in the Sanity project's API CORS settings for Studio.

Run `pnpm dev` and open [the portfolio](http://localhost:3001). The same
Astro server hosts [Studio](http://localhost:3001/studio) and
[Files](http://localhost:3001/files).  See [the content guide](content-and-pages.md).

## Environment

The [web example](../apps/web/.env.example) lists all settings. Astro embeds
`PUBLIC_*` values in the build. Use the production origin, including its
scheme, for `PUBLIC_WEB_URL` in production. Rebuild when changing any public
setting. Never put a token in a public variable.

| Setting | Where to configure it |
| --- | --- |
| `PUBLIC_SANITY_PROJECT_ID`, `PUBLIC_SANITY_DATASET`, `PUBLIC_WEB_URL` | Build environment |
| `PUBLIC_GA_MEASUREMENT_ID`, `PUBLIC_SENTRY_DSN` | Optional build settings for analytics and browser error reports |
| `SANITY_API_READ_TOKEN` | Server-only Viewer token for Sanity Presentation. Published reads and the badge build use no token. |
| `SANITY_WEBHOOK_SECRET` | Optional Worker secret for signed cache invalidation. Use a different random value from all other secrets. |
| `ARCJET_KEY` | Optional Worker secret for request protection |
| `GISCUS_REPO`, `GISCUS_REPO_ID`, `GISCUS_CATEGORY`, `GISCUS_CATEGORY_ID` | Public IDs from [Giscus](https://giscus.app). Set all four for the release check and in the Worker runtime. Comments are enabled by default. |
| Files credentials | Follow [OneDrive setup](files.md). Reconnect the owner account once when migrating. |

For local work, keep credentials in the ignored web environment file. Wrangler
also supports `.dev.vars` for local Worker secrets. If you use that file, put
all local Worker bindings there. Build scripts read the shell or web env files.

## Architecture

Use **one Astro Worker on one origin**. Astro 7 runs in server mode with the
Cloudflare adapter. Hashed assets and badge previews are static. CMS routes
render on demand so a new slug, translation or draft is reachable without a
build. Studio uses `/studio` and OneDrive uses `/files`. A separate Worker
would make sense if Files needed isolated secrets, a different owner or its own
deployment schedule. Keep its access checks in `@repo/files/server`.

- Public pages use the [Sanity image service](https://www.sanity.io/docs/astro)
  and Sanity CDN transforms. Native image binaries such as `@astrojs/image-napi`
  cannot run inside the Worker. Astro fonts ship locally from npm.
- The badge starts its Three.js worker when visible. Its static fallback and
  portrait come from the [capture pipeline](../apps/web/scripts/lanyard/README.md).
  Rebuild after editing the badge face or portrait. The interactive folder
  and Files use React islands. Studio manages its own React client.
- Article and project cards render with Takumi WebAssembly on the share route.
  Local font assets cover Latin, Japanese and Simplified Chinese. The renderer
  is absent from reader JavaScript. Measure uncached card rendering on
  Cloudflare before deciding whether to generate cards at build time.
- [OneDrive ZIPs](files.md#browser-zip-downloads) are assembled in the browser.
  Each file and listing page is an independent request to the Worker.
- Upload each résumé PDF under **Profile → Downloadable PDF**. No client
  compiler or PDF service is required. The HTML résumé and download are
  independent. Publishing edits to the HTML does not rewrite the file.
- Configure [Giscus](../packages/comments/README.md) for comments. Missing IDs
  or a blocked widget leave the article readable. The Google measurement ID
  enables Partytown. GA uses denied analytics and ad storage by default, so it
  can send cookieless measurements. Leave the measurement ID unset to avoid
  sending analytics. A valid public Sentry DSN enables browser error reports.
  Neither runs in preview or on a Giscus sign-in callback. Arcjet activates
  with its Worker key. If configured protection is unavailable, Files API
  requests fail closed and public pages remain readable.

## Workers Free limits

Check the [current platform limits](https://developers.cloudflare.com/workers/platform/limits/)
when reviewing a release. Compare Wrangler’s `Total Upload` against **64 MiB
uncompressed**. Cloudflare removed the compressed-size limit in September 2026.
The gzip number is informational. Static assets have separate limits of 20,000
files and 25 MiB per file on Free.

The [Free plan](https://developers.cloudflare.com/workers/platform/pricing/)
allows 100,000 Worker invocations per account per day, 50 external subrequests
per invocation and 10 ms of CPU per HTTP request. Static asset requests served
directly without invoking the Worker are free and unlimited. Network wait time
does not count as CPU time. A dry run verifies packaging only.

After deployment check startup time (under one second), CPU time and
**Errors by outcome** in Cloudflare Workers metrics. Test cache misses on the
homepage, blog index, localized share images, Studio previews and large file
downloads. Include Arcjet if it will be enabled. Check for `exceededCpu` and
memory errors (128 MB per isolate). If cold card requests exceed the budget,
consider generating the localized PNGs at build time. Keep draft URLs and
private file paths out of logs.

## Edge caching and publishing

[Astro route caching](https://docs.astro.build/en/guides/caching/) uses
[Workers Caching](https://developers.cloudflare.com/workers/cache/). Only
successful, query-free public reads on the listed routes qualify. HTML uses a
60-second TTL and 30 seconds of stale-while-revalidate. A first visit or
language switch sets a locale cookie and bypasses the cache. Subsequent visits
with only that cookie can share a response. Public cards cache for one hour
with 60 seconds of stale-while-revalidate. `Vary: Cookie` separates variants.
Authorization, extra cookies, Studio, Files, redirects, errors, API routes
and preview sessions do not opt in. The adapter sets a CDN default of
`no-store`. Cache hits happen before Worker execution, including Arcjet.
Keep authentication and personalized data out of cacheable routes.
A failed Sanity read marks the response private even if the page or image still renders.
Existing analytics cookies and any other extra cookie continue to bypass shared caching.

On a deployed Worker compare the CDN status for a fresh visit, a second visit
with only the locale cookie, an analytics cookie and a preview. Ensure previews
stay private and a publish webhook invalidates published HTML and card variants.

## Reader security and diagnostics

Published reader pages stage a Content Security Policy in report-only mode.
Check the browser console and `securitypolicyviolation` events while exercising
the badge, contributions, music, Giscus, analytics and themes. No remote report
collector is configured. Studio, preview sessions and Files use independent
policies. Files keeps its enforced CSP. Review violations before enforcement.

The Worker emits structured failures for CMS reads, webhook purges and stale
OneDrive listing refreshes. Search Workers Logs by `operation` and `outcome`.
Automatic invocation logging and distributed traces are disabled to keep
preview callback URLs and file paths out of persisted request telemetry.
Review data retention and URL collection before enabling sampled traces.

For prompt updates, create a **Sanity document webhook** after deploying.

1. Generate a secret with `openssl rand -hex 32`. Save the same value as
   `SANITY_WEBHOOK_SECRET` in Worker secrets and the webhook's Secret field.
2. Select `production`, HTTPS POST to the production origin at
   `/api/sanity/revalidate`, and create, update and delete events. Leave draft
   and version events off. Use a small projection such as
   `{"_id": coalesce(after()._id, before()._id)}`.
3. Verify a publish returns 204 in Sanity's delivery log. The handler accepts
   a signed body up to 4096 bytes within five minutes of signing. It purges
   the fixed `portfolio` tag because navigation, translations and cards share
   documents. A missing secret or unavailable purge returns 503. An invalid
   signature returns 401. Content still expires by TTL without a webhook.
   With a webhook secret configured, Worker cache misses query Sanity's origin
   directly so a stale Sanity CDN response cannot refill a purged page or card.
   Without a webhook, published reads use the Sanity API CDN.

Presentation validates a same-origin preview URL and sets a four-hour signed
HttpOnly cookie. It accepts drafts and published content, bypasses the Sanity
CDN, returns `private, no-store` and loads the native Visual Editing overlay.
SEO and share cards always use published values. Use a Viewer token only.
Configure a stable [Astro encryption key](https://docs.astro.build/en/guides/server-islands/)
with `pnpm --filter web exec astro create-key` and supply `ASTRO_KEY` privately
at build time so cached server islands survive deployments.

## Checks and local production build

```sh
pnpm check
pnpm check:astro
pnpm security:check
pnpm typecheck
pnpm test
pnpm build
pnpm --filter web exec wrangler deploy --dry-run
pnpm --filter web start
```

`pnpm check` runs Biome via Ultracite, then runs the recommended
[Landmines](https://github.com/interfere-inc/landmines) rules via Oxlint.
Oxlint's built-in correctness checks are off to avoid duplicating Biome.
The Landmines correctness rules remain enabled.

`pnpm security:check` checks the full lockfile against npm advisories and
fails at moderate severity or higher. Keep the 24-hour release delay when
updating dependencies. Review the [workspace overrides](../pnpm-workspace.yaml)
after Sanity CLI and SVGO updates. Remove a pin when the upstream package
resolves a fixed release and the audit, type generation and build still pass.

Run `pnpm fix` for Biome fixes.
Run `pnpm format:astro` for Astro components.
`pnpm boundaries` enforces workspace dependency rules and `pnpm unused` checks
files, imports, dependencies and exports with Knip. Both run in `pnpm check`.
Knip's package exceptions cover Arcjet's generated imports, the npm font
provider, CLI-only tools and generator-owned UI exports. Review those exceptions
when integrations change. Leave generated files to their own tools.
Use `pnpm ui:add <name> --diff` to inspect individual shadcn changes, then
`pnpm ui:add <name>` to add a component. Keep authored extensions separate.
Run `pnpm --filter @repo/cms typegen` after changing schemas or GROQ projections.

`pnpm typecheck` runs the workspace checks before the root TypeScript project.
That project covers the Playwright specs, config and Turbo generator and uses
the declarations produced by Astro. New shared packages generated by Turbo
declare their TypeScript dependencies and receive the shared boundary tag.
Choose the appropriate tag for the package if its responsibility differs.

Maintain the English, Japanese and Chinese interface dictionaries together in
`packages/internationalization/messages/`. Tests check every key, nonempty
string and interpolation token. Sanity translations remain in Studio.

Landmines checks all tests. Five rules track existing findings with exact per-file counts in
[`.oxlintrc.json`](../.oxlintrc.json). Lower a count or remove the entry when
you fix a finding. The `no-test-doubles` rule has no per-file count option,
so only the listed test files use warnings for that rule. Run `pnpm lint` to
see them. The quiet check still fails if their combined count exceeds the
`--max-warnings` limit in [package.json](../package.json). Lower that limit as
mocks are removed and take files off the list once they are clean.

Build at the repository root so the lanyard snapshot is prepared before Turbo
hashes inputs. The build runs tests, captures badge previews with pinned
Chromium, bundles the PDF viewer engine and social fonts, and builds the Worker. Use the
production preview to check the output locally.

For browser coverage, install Chromium and build for the test origin. The
Playwright suite starts the built Worker in Miniflare on port 3101. It uses
published Sanity content and fixtures for Files, GitHub activity and a sample
article. Drafts use a local fixture unless a real Viewer token is supplied.
Set the four Giscus identifiers to exercise the comments widget with its
iframe stubbed in the browser.

```sh
pnpm exec playwright install chromium webkit
pnpm build:browser
pnpm test:browser
```

Chromium runs the full desktop and mobile suite. WebKit also checks the
header, language picker, contribution calendar, homepage project list and
blog filters at desktop and iPhone sizes.
The browser build runs the badge capture once with the local multilingual
fixture. The Playwright projects serve those WebP files from the smoke-test
cache. Rerun `pnpm build:browser` after changing the badge renderer or fixture.

## Continuous integration

Set the GitHub Actions repository **variable** `PUBLIC_SANITY_PROJECT_ID` to
the public project identifier. The [workflow](../.github/workflows/checks.yml)
reads the public production dataset, uses local fixture services for private
operations and a generated local Astro key. It runs on pull requests, pushes
to main and a weekly schedule. No Worker API token, Sanity viewer token,
OneDrive credentials or production secrets are required. It checks the frozen
install, security advisories, lints, formatting, types, unit tests, schema drift,
Worker build, Wrangler dry run and Playwright with and without Giscus configured.

The repository allowlist permits `actions/checkout@v3` and `actions/setup-node@v3`.
CI installs the same pnpm release as local development through npm. When the
allowlist permits current releases, pin both actions to reviewed commit SHAs.

## Deploy to Cloudflare Workers

1. Configure the production build settings above. Add the HTTPS origin with
   credentials in Sanity's CORS settings. The same origin serves `/studio`.
2. Sign in with `pnpm --filter web exec wrangler login` or configure Cloudflare
   credentials in CI. Review the Worker name and compatibility date in
   [wrangler.jsonc](../apps/web/wrangler.jsonc).
3. Run `pnpm --filter web release:check`. The production command checks
   the HTTPS origin, public Sanity project, production dataset, private
   `ASTRO_KEY` in the build shell and four Giscus identifiers. Only the public
   build-time origin sets Astro's `site` and all canonical links. Keep the same
   Giscus IDs in the Worker settings. Wrangler preserves dashboard variables.
   Run `pnpm build` and `pnpm --filter web exec wrangler deploy --dry-run`.
   Check the bundle size against your Workers plan. The Astro adapter writes
   Wrangler's deployment configuration and binds the generated static assets.
4. For an actual release, run `pnpm run deploy` from the repository root.
   This builds and deploys the Worker. Set the required runtime values in
   Workers settings and use secrets for sensitive values. You can also set a
   secret with `pnpm --filter web exec wrangler secret put SANITY_API_READ_TOKEN`.
5. Test the Worker before moving traffic. Verify localized pages, a share image,
   Studio sign-in, both preview perspectives, Giscus and a download in Files.
   Check the résumé link per language and webhook delivery. The schema no
   longer uses publication or bibliography fields. Existing documents are
   untouched. Review any field cleanup separately before changing production data.
   Attach the production domain in **Workers & Pages → Settings →
   Domains & Routes** when ready.

## Project skills

Restore project skills with the workspace [skills CLI](https://github.com/vercel-labs/skills)
to use the audited version of its archive library. Review upstream instructions
before using them. The installed skill directories remain outside Git.

```sh
pnpm exec skills install --agent codex --frozen-lockfile
```

Use the Sanity toolkit for schemas, Portable Text and previews, Cloudflare's
Workers, Wrangler and web performance skills for the runtime, and the installed
Turbo documentation for workspace changes. Use [Astro Docs MCP](https://mcp.docs.astro.build/mcp)
for first-party Astro guidance.
