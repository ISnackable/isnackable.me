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

The optional Sanity auto-tag function has a separate release.
`pnpm --filter @repo/cms run deploy` publishes the schema and blueprint.
The function can use AI credits and update tags and technologies on published documents.

## Publishing and cache invalidation

Published HTML caches for 60 seconds and share images for one hour. Studio,
draft previews, Files and API routes bypass the reader cache. Verify that
previews return `private, no-store` and share images use published content.

For immediate invalidation, create a Sanity document webhook on `production`.

1. Generate a secret with `openssl rand -hex 32`. Set it as `SANITY_WEBHOOK_SECRET`
   in Worker secrets and as the webhook secret in Sanity.
2. Send HTTPS POST requests to `/api/sanity/revalidate` on the production origin
   for creates, updates and deletes. Exclude drafts and versions. Use the projection
   `{"_id": coalesce(after()._id, before()._id)}`.
3. Publish a change and check for HTTP 204 in the Sanity delivery log. Verify
   the updated page and its share image.
