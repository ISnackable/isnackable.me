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
| Shared URL conventions and site identity | [Routes](../packages/config/routes.ts) and [branding](../packages/config/site.ts). Use `localizedPath` for section links and `contentPath` with raw slugs for entries. |
| Locale selection and translations | [Internationalization](../packages/internationalization) |
| Shared controls, themes and styles | [Design system](../packages/design-system) |
| Security headers | [Security](../packages/security) defines the shared Nosecone settings and reader policy. [Request policy](../apps/web/src/server/request-policy.ts) selects headers for each route. |
| Shared compiler settings | [TypeScript config](../packages/typescript-config) |

Use `@/` for web source and `@repo/` for workspace source. Import the module
that owns the behavior directly. Keep app-specific integrations in the app.
Use a package for a shared contract or a domain with its own entry points,
such as Studio, a Sanity Function or the OneDrive CLI.

Keep shared paths in sync with the Astro page filenames. Files has a separate
[share image endpoint](../apps/web/src/pages/files-static/opengraph-image.ts)
so a OneDrive item can be named `opengraph-image`. Vite bundles the file details
illustration with the [Files UI](../packages/files/ui/file-details.tsx).

## Build and workspace tools

[pnpm workspaces](../pnpm-workspace.yaml) link the shared TypeScript sources.
The web app is the only deployable Worker. Root `dev` and `build` commands run
that app directly. [Turbo](../turbo.json) schedules and caches tests and type
checks across packages, and checks which packages can depend on one another.
[Knip](../knip.json) catches unused dependencies and production files that
only tests import. The [code rules](code-rules.md) cover lint and formatting.

## Follow a published article

1. The [post schema](../packages/cms/schemas/documents/post.ts) defines the
   editor fields. The [blog queries](../packages/cms/queries/blog.ts) select the
   reader fields. Regenerate types after changing either.
2. The [blog reader](../packages/cms/data/blog.ts) calls
   [sanityFetch](../packages/cms/server/fetch.ts). Middleware opens one request
   scope for duplicate reads and sync tags. Only an authenticated preview
   gets a [client with a Viewer token](../packages/cms/server/client.ts).
3. The [article route](../apps/web/src/pages/[locale]/blog/[slug].astro)
   resolves the article, layout and published metadata before rendering.
   Blog, project and legal detail queries select layout fields inside the
   matching document. A missing slug costs one public lookup. The
   [standalone 404](../apps/web/src/pages/404.astro) needs no CMS data.
   Previews read published metadata separately from the draft.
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
- **The badge** starts as an [Astro preview](../apps/web/src/components/home/lanyard/LanyardPreview.astro)
  with inline SVG hardware, a portrait and HTML text. The preview and worker
  share the same profile, [face layout](../apps/web/src/components/home/lanyard/face.ts)
  and [camera measurements](../apps/web/src/components/home/lanyard/layout.ts).
  The [controller](../apps/web/src/components/home/lanyard/controller.ts)
  transfers the decoded portrait to the worker when the badge becomes visible.
  Three.js and physics run there. The preview stays visible until the worker
  draws the matching frame. Reduced motion starts at rest and skips the fade.
  If startup fails, the preview stays readable.

When changing the badge, run the [browser tests](../tests/browser/lanyard.spec.ts)
to compare its outline against the first WebGL frame with the fade paused.
The [reader tests](../tests/browser/reader-layout.spec.ts) check the published
preview with JavaScript disabled in Chromium and WebKit.

## Review a change

Read the [code and review rules](code-rules.md) for naming, control flow,
boundary checks and test exceptions. Run [the verification steps](development.md#verify-changes)
from the root. Use `pnpm lint` to see remaining test-double warnings.
