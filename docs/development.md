# Build and deploy the Worker

Start with the [local setup](../README.md#run-locally). Run commands from the
repository root so the build prepares the badge images before Turbo caches them.

## Verify changes

```sh
pnpm check
pnpm security:check
pnpm typecheck
pnpm test
pnpm exec playwright install chromium webkit
pnpm build
pnpm --filter web exec cf deploy --dry-run --prebuilt
pnpm --filter web start
```

`pnpm check` covers formatting, linting, package boundaries and unused code.
See [package ownership](architecture.md) and [the code rules](code-rules.md).
After changing Sanity schemas or GROQ projections, run
`pnpm --filter @repo/cms typegen` and commit the updated types.

The badge build uses [Playwright’s Chromium](https://playwright.dev/docs/browsers).
Install the browsers after upgrading Playwright. Linux CI uses
`pnpm exec playwright install --with-deps chromium webkit`. For an explicit
Chromium binary, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.

Run `pnpm build:browser` and `pnpm test:browser`. This builds for a local test origin
and runs the Worker on port 3101. The [GitHub workflow](../.github/workflows/checks.yml)
needs the repository variable `PUBLIC_SANITY_PROJECT_ID`. It uses published
content and local fixtures for private operations. It needs no production secrets.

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
  Fonts are self-hosted and link prefetching is opt-in.
- Render Portable Text through [RichText](../apps/web/src/components/content/RichText.astro)
  so articles and modules share heading anchors and link handling. When adding
  a Studio code language, check the [server highlighter](../apps/web/src/components/content/highlight.ts).
  Refractor registers grammars once per Worker isolate. Unrecognized languages
  render as escaped plain text.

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

## Production configuration

Use the [environment example](../apps/web/.env.example) for variable names.
Rebuild after changing public settings or the badge face or portrait.

| Where | Setting |
| --- | --- |
| Build | Set `PUBLIC_WEB_URL` to the canonical HTTPS origin, `PUBLIC_SANITY_PROJECT_ID` to the public project ID and `PUBLIC_SANITY_DATASET=production`. |
| Private build shell | Generate `ASTRO_KEY` once with `pnpm --filter web exec astro create-key`. Keep it stable across releases so cached server islands still work. |
| Release check and Worker secrets | Set `GISCUS_REPO`, `GISCUS_REPO_ID`, `GISCUS_CATEGORY` and `GISCUS_CATEGORY_ID` from [Giscus](https://giscus.app/). Enable Discussions and install the Giscus app on the public repository. |
| Worker secrets | Use a Sanity Viewer token for `SANITY_API_READ_TOKEN` to enable Presentation. Configure [OneDrive and Upstash](files.md) for Files. |
| Optional integrations | Set `PUBLIC_GA_MEASUREMENT_ID` and `PUBLIC_SENTRY_DSN` at build time for analytics and browser error reports. Set `ARCJET_KEY` as a Worker secret for request protection. |

Allow the production origin with credentials in Sanity's API CORS settings.
Studio uses `/studio` on that origin. In Studio, upload a PDF under **Profile →
Downloadable PDF** for each résumé language. Posts allow comments by default.
Turn off **Allow comments** on an individual post to hide its discussion.

## Deploy to Cloudflare Workers

The [Astro adapter](https://docs.astro.build/en/guides/integrations-guide/cloudflare/)
reads [cloudflare.config.ts](../apps/web/cloudflare.config.ts) and writes
`apps/web/.cloudflare/output`. Both Miniflare and `cf deploy --prebuilt` consume
this output. Rebuild with the production origin after any browser build.

**Before the first deployment with the [Cloudflare CLI](https://developers.cloudflare.com/cf/wrangler/migrate/)**,
review dashboard settings. The new config has no Wrangler `keep_vars` option.
Plain-text dashboard variables can disappear on deployment. Store runtime
settings managed outside the repo as [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/),
including Giscus identifiers, Files settings and any `READER_CACHE_TTL`
override. Keep optional integrations unset when unused. The dry run cannot
verify values in the dashboard.

1. Sign in with `pnpm --filter web exec cf auth login`. Review the Worker name
   and compatibility date in the config.
2. Run `pnpm --filter web release:check`, build with the production settings and
   check `pnpm --filter web exec cf deploy --dry-run --prebuilt` against the
   [Workers limits](https://developers.cloudflare.com/workers/platform/limits/).
3. Run `pnpm run deploy` to validate the configuration, run tests, build and deploy.
   Attach the custom domain under **Workers & Pages → Settings → Domains & Routes**.
4. Verify localized pages, share images, Studio sign-in, draft and published
   previews, comments, résumé downloads and Files. Check CPU time and errors on
   uncached requests, especially share images. A dry run only checks packaging.

## Publishing and cache invalidation

[Astro’s experimental Cloudflare provider](https://docs.astro.build/en/guides/caching/#cloudflare)
enables [Workers Cache](https://developers.cloudflare.com/workers/cache/) on the
existing Worker. Keep the default per-version cache isolation. Each deployment
starts cold. A hit skips Worker code, including request middleware and Arcjet.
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

### Roll out on the short TTLs

1. Keep the Worker variable `READER_CACHE_TTL=short` or leave it unset.
   Deploy the Worker, disable any old document webhook targeting this endpoint
   and remove its obsolete secret. Generate a fresh 32-byte secret with
   `openssl rand -hex 32` and keep it in a secret manager. Set
   `SANITY_REVALIDATE_SECRET` as a Worker secret. Never put it in a public
   variable, the Blueprint, or a build artifact.
2. Check [Functions availability and usage](https://www.sanity.io/docs/functions/functions-introduction)
   and export `PUBLIC_SANITY_PROJECT_ID` in the CLI shell, matching the Worker
   build. Select the existing stack that owns `auto-tag`.

   ```sh
   export SANITY_PROJECT_ID="$PUBLIC_SANITY_PROJECT_ID"
   pnpm --filter @repo/cms exec sanity blueprints stacks --project-id "$SANITY_PROJECT_ID"
   export SANITY_BLUEPRINT_STACK_ID="<existing stack ID>"
   ```

   The [Blueprint](../packages/cms/sanity.blueprint.ts) scopes one
   [sync tag Function](https://www.sanity.io/docs/functions/sync-tag-function-quickstart)
   to that project's `production` dataset. Sanity allows one per dataset.
   The same Blueprint deploys `auto-tag`, which can use AI credits and edit
   published posts and projects.
3. Run `pnpm --filter @repo/cms exec sanity blueprints plan`. Expect a new
   `invalidate-sync-tags` resource. Review any `auto-tag` source, filter and
   projection changes against the live stack before deploying. A change to
   the filter can affect which documents trigger AI edits.
   Deploy with `pnpm --filter @repo/cms exec sanity blueprints deploy --fn-installer pnpm`.
   The [installer flag](https://www.sanity.io/docs/blueprints/project-layout-and-monorepos)
   accounts for the lockfile at the repository root. Use
   `pnpm --filter @repo/cms run deploy` when also publishing the schema.
   Check the deployed stack with `pnpm --filter @repo/cms exec sanity blueprints info`.
4. Set the [deployed Function variables](https://www.sanity.io/docs/functions/function-env-vars)
   using the same secret from your secret manager. In a private shell with
   command tracing disabled, set `SANITY_REVALIDATE_SECRET` and set
   `PUBLIC_WEB_URL` to the canonical HTTPS origin.

   ```sh
   pnpm --filter @repo/cms exec sanity functions env add invalidate-sync-tags SANITY_REVALIDATE_URL "${PUBLIC_WEB_URL%/}/api/sanity/revalidate"
   pnpm --filter @repo/cms exec sanity functions env add invalidate-sync-tags SANITY_REVALIDATE_SECRET "$SANITY_REVALIDATE_SECRET"
   ```

5. Verify the live behavior below, including the Function's `done()` callback.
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
