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

Set `PUBLIC_SANITY_PROJECT_ID` and `PUBLIC_SANITY_DATASET` in both copies.
The CMS copy is for Sanity CLI commands. Set `PUBLIC_WEB_URL` in the web copy
to `http://localhost:3001` for local work. Add that exact origin with
credentials enabled in the Sanity project's API CORS settings for Studio.

Run `pnpm dev` and open [the portfolio](http://localhost:3001). The same
Astro server hosts [Studio](http://localhost:3001/studio) and
[Files](http://localhost:3001/files). Publish site settings and a homepage in
Studio to populate a new dataset. See [the content guide](content-and-pages.md).

## Environment

The [web example](../apps/web/.env.example) lists all settings. Astro embeds
`PUBLIC_*` values in the build. Use the production origin, including its
scheme, for `PUBLIC_WEB_URL` in production. Rebuild when changing any public
setting. Never put a token in a public variable.

| Setting | Where to configure it |
| --- | --- |
| `PUBLIC_SANITY_PROJECT_ID`, `PUBLIC_SANITY_DATASET`, `PUBLIC_WEB_URL` | Build environment |
| `PUBLIC_GA_MEASUREMENT_ID`, `PUBLIC_SENTRY_DSN` | Optional build settings for analytics and browser error reports |
| `SANITY_API_READ_TOKEN` | Worker secret for Presentation previews or a private dataset. Also provide it during the build for a private dataset. Use a Viewer token. |
| `ARCJET_KEY` | Optional Worker secret for request protection |
| `GISCUS_REPO`, `GISCUS_REPO_ID`, `GISCUS_CATEGORY`, `GISCUS_CATEGORY_ID` | Optional runtime settings from [Giscus](https://giscus.app). Set all four to enable comments on opted-in posts. |
| Files credentials | Follow [OneDrive setup](files.md) if using Files. Reconnect the owner account once when migrating. |

For local work, keep credentials in the ignored web environment file. Wrangler
also supports `.dev.vars` for local Worker secrets. If you use that file, put
all local Worker bindings there. Build scripts read the shell or web env files.

The Worker renders published content on request using Sanity's API CDN.
Presentation uses a signed session, bypasses the CDN and disables caching.
No revalidation webhook is required. The badge's static previews and portrait
are generated at build time. Rebuild after changing the badge to refresh them.
See [lanyard capture](../apps/web/scripts/lanyard/README.md) for local options.
The résumé is HTML. Its PDF download compiles in a browser worker on demand
and needs JavaScript and access to the Typst packages and fonts.

## Checks and local production build

```sh
pnpm check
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

Run `pnpm fix` for Biome fixes.
Format Astro components with
`pnpm --filter web exec prettier --plugin prettier-plugin-astro --write 'src/**/*.astro' '__tests__/fixtures/*.astro'`.
Run `pnpm --filter @repo/cms typegen` after changing schemas or GROQ projections.

Landmines checks all tests. Six rules track existing findings with exact per-file counts in
[`.oxlintrc.json`](../.oxlintrc.json). Lower a count or remove the entry when
you fix a finding. The `no-test-doubles` rule has no per-file count option,
so only the listed test files use warnings for that rule. Run `pnpm lint` to
see them. The quiet check still fails if their combined count exceeds the
`--max-warnings` limit in [package.json](../package.json). Lower that limit as
mocks are removed and take files off the list once they are clean.

Build at the repository root so the lanyard snapshot is prepared before Turbo
hashes inputs. The build runs tests, generates document viewer assets, compresses
the Typst compiler, prepares social card fonts and builds the Worker. Use the
production preview to check the output locally.

For browser coverage, install Chromium and build for the test origin. The
Playwright suite starts the built Worker in Miniflare on port 3101. It uses
published Sanity content and fixtures for Files, GitHub activity and a sample
article. Drafts use a local fixture unless a real Viewer token is supplied.
Set the four Giscus identifiers to exercise the comments widget with its
iframe stubbed in the browser.

```sh
pnpm exec playwright install chromium
pnpm build:browser
pnpm test:browser
```

## Deploy to Cloudflare Workers

1. Configure the production build settings above. Add the HTTPS origin with
   credentials in Sanity's CORS settings. The same origin serves `/studio`.
2. Sign in with `pnpm --filter web exec wrangler login` or configure Cloudflare
   credentials in CI. Review the Worker name and compatibility date in
   [wrangler.jsonc](../apps/web/wrangler.jsonc).
3. Run `pnpm build` and `pnpm --filter web exec wrangler deploy --dry-run`.
   Check the bundle size against your Workers plan. The Astro adapter writes
   Wrangler's deployment configuration and binds the generated static assets.
4. For an actual release, run `pnpm run deploy` from the repository root.
   This builds and deploys the Worker. Set the required runtime values in
   Workers settings and use secrets for sensitive values. You can also set a
   secret with `pnpm --filter web exec wrangler secret put SANITY_API_READ_TOKEN`.
5. Test the Worker before moving traffic. Verify localized pages, a share image,
   Studio sign-in and Presentation. If enabled, check the Files connection and
   downloads. Attach the production domain in **Workers & Pages → Settings →
   Domains & Routes** when ready.
