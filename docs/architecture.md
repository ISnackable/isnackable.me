# Where code belongs

Start with the feature that needs the change. Keep a value beside its consumer
until another module needs it. For example, the [hero schema](../packages/cms/schemas/objects/hero-section.ts)
owns the image fields it repeats. The [listing sections](../packages/cms/schemas/objects/listing-sections.ts)
share one set of introduction fields. The [badge field](../packages/cms/schemas/objects/badge-field.ts)
has its own file because it defines a complete editor within the hero.

## Workspace map

| Change | Start here |
| --- | --- |
| URL, HTTP response, redirect or preview | [Astro pages](../apps/web/src/pages), [middleware](../apps/web/src/middleware.ts) and [server](../apps/web/src/server) |
| Reader UI and interactions | [Web components](../apps/web/src/components) grouped by feature. Keep the template and its browser code together. |
| Metadata, JSON-LD and share images | [Web SEO](../apps/web/src/server/seo) |
| Comments, analytics or error reporting | [Giscus](../apps/web/src/lib/giscus.ts), [layout](../apps/web/src/components/layout) and [telemetry](../apps/web/src/lib/telemetry) |
| Content, Studio or publish events | [CMS](../packages/cms) owns the schema, queries, Sanity clients, Studio and Functions. |
| OneDrive | [Files](../packages/files) owns the browser, HTTP contracts, Graph access, Redis and the owner CLI. |
| Shared URL conventions and site identity | [Config](../packages/config). Use `contentPath` with raw slugs. |
| Locale selection and translations | [Internationalization](../packages/internationalization) |
| Shared controls, themes and styles | [Design system](../packages/design-system) |
| Bot policies and security headers | [Security](../packages/security). The Worker applies them to requests. |
| Shared compiler settings | [TypeScript config](../packages/typescript-config) |

Use `@/` for web source and `@repo/` for workspace source. Import the module
that owns the behavior directly. Keep app-specific integrations in the app.
Use a package for a shared contract or a domain with its own entry points,
such as Studio, a Sanity Function or the OneDrive CLI.

## Follow a published article

1. The [post schema](../packages/cms/schemas/documents/post.ts) defines the
   editor fields. The [blog queries](../packages/cms/queries/blog.ts) select the
   reader fields. Regenerate types after changing either.
2. The [blog reader](../packages/cms/data/blog.ts) calls
   [sanityFetch](../packages/cms/server/fetch.ts). Middleware opens one request
   scope for duplicate reads and sync tags. Only an authenticated preview
   gets a [client with a Viewer token](../packages/cms/server/client.ts).
3. The [article route](../apps/web/src/pages/[locale]/blog/[slug].astro)
   prepares the data for the layout and content components. Finish reads
   before rendering so the response includes every dependency.
4. The [reader cache](../apps/web/src/server/reader-cache.ts) checks the original
   request and response before opting in. A failed or untagged query makes
   the whole render private. The [invalidation Function](../packages/cms/functions/invalidate-sync-tags)
   sends signed tag batches to the [Worker](../apps/web/src/server/revalidate.ts).
   See [rollout and verification](development.md#publishing-and-cache-invalidation).

This follows the [Sanity Observatory example](https://github.com/sanity-io/sanity-astro/tree/4e8a4feb85a89b63498d021b19693b8b533ca92e/apps/observatory/src/sanity)
by separating the client, request handling and query definitions. Here, queries
are grouped by content type or use case. Reusable projections live in
[fragments](../packages/cms/queries/fragments.ts).

## Two boundaries worth checking

- **Files** shares [contracts](../packages/files/contracts) between its UI and
  server. Only the server may import OneDrive credentials or Redis. Its
  [first-page cache](../packages/files/server/browse-cache.ts) is independent
  of the Worker page cache. Cursor requests go straight to the drive reader.
- **The badge** has a [browser controller, worker and renderer](../apps/web/src/components/home/lanyard).
  The [preview scripts](../apps/web/scripts/lanyard) capture the same scene
  at build time. Include new rendering inputs in the fingerprint in
  [generate.mjs](../apps/web/scripts/lanyard/generate.mjs) so previews refresh.

## Review a change

Use names that describe what a function returns or changes. Explain constraints
that a caller could miss, such as a background refresh outliving the request.
Keep tests in the owning workspace and cross-feature flows in
[Playwright](../tests/browser).

[`pnpm check`](development.md#verify-changes) includes [Turbo boundaries](../turbo.json)
and [Oxlint](../.oxlintrc.json). The production rules flag nested ternaries,
shadowed names, more than five parameters, nesting beyond four levels and
cyclomatic complexity above 20. Split by responsibility when a function
crosses those limits. Run `pnpm lint` to see remaining test-double warnings.
