# Build and deploy the Worker

Start with the [local setup](../README.md#run-locally). Run commands from the
repository root so the build prepares the badge images before Turbo caches them.

## Verify changes

```sh
pnpm check
pnpm security:check
pnpm typecheck
pnpm test
pnpm build
pnpm --filter web exec wrangler deploy --dry-run
pnpm --filter web start
```

`pnpm check` covers formatting, linting, package boundaries and unused code.
After changing Sanity schemas or GROQ projections, run
`pnpm --filter @repo/cms typegen` and commit the updated types.

For Playwright, run `pnpm exec playwright install chromium webkit`, then
`pnpm build:browser` and `pnpm test:browser`. This builds for a local test origin
and runs the Worker on port 3101. The [GitHub workflow](../.github/workflows/checks.yml)
needs the repository variable `PUBLIC_SANITY_PROJECT_ID`. It uses published
content and local fixtures for private operations. It needs no production secrets.

## Production configuration

Use the [environment example](../apps/web/.env.example) for variable names.
Rebuild after changing public settings or the badge face or portrait.

| Where | Setting |
| --- | --- |
| Build | Set `PUBLIC_WEB_URL` to the canonical HTTPS origin, `PUBLIC_SANITY_PROJECT_ID` to the public project ID and `PUBLIC_SANITY_DATASET=production`. |
| Private build shell | Generate `ASTRO_KEY` once with `pnpm --filter web exec astro create-key`. Keep it stable across releases so cached server islands still work. |
| Release check and Worker variables | Set `GISCUS_REPO`, `GISCUS_REPO_ID`, `GISCUS_CATEGORY` and `GISCUS_CATEGORY_ID` from [Giscus](https://giscus.app/). Enable Discussions and install the Giscus app on the public repository. |
| Worker secrets | Use a Sanity Viewer token for `SANITY_API_READ_TOKEN` to enable Presentation. Configure [OneDrive and Upstash](files.md) for Files. |
| Optional integrations | Set `PUBLIC_GA_MEASUREMENT_ID` and `PUBLIC_SENTRY_DSN` at build time for analytics and browser error reports. Set `ARCJET_KEY` as a Worker secret for request protection. |

Allow the production origin with credentials in Sanity's API CORS settings.
Studio uses `/studio` on that origin. In Studio, upload a PDF under **Profile →
Downloadable PDF** for each résumé language. Posts allow comments by default.
Turn off **Allow comments** on an individual post to hide its discussion.

## Deploy to Cloudflare Workers

1. Sign in with `pnpm --filter web exec wrangler login`. Review the Worker name
   and compatibility date in [wrangler.jsonc](../apps/web/wrangler.jsonc).
   Wrangler preserves dashboard variables. Keep credentials in Worker secrets.
2. Run `pnpm --filter web release:check`, build with the production settings and
   check the Wrangler dry run against the [Workers limits](https://developers.cloudflare.com/workers/platform/limits/).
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
following [Sanity’s Astro example](https://github.com/sanity-io/sanity-astro/blob/main/apps/observatory/src/sanity/fetch.ts).
Await all CMS reads in page frontmatter, including `getReaderPage` for settings,
footer links and SEO. Astro can send headers before nested components finish.
A failed query or missing tags prevents shared caching. Published queries use
`cacheMode: "noStale"` on the API CDN. Preview sessions use the authenticated API
and stay private, including when viewing the published perspective.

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

5. Verify the live behavior below. Only then set the Worker runtime variable
   `READER_CACHE_TTL=extended`. Without the signing secret the Worker always
   uses short TTLs. To roll back, restore `short` and deploy a fresh Worker
   version so existing long-lived entries cannot be served.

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
