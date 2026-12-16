# AGENTS.md

Repo-specific guidance for AI agents working in this project. Read this before editing.

## Implementation priorities

- Do not add or retain backwards-compatibility paths.
- Choose the simplest implementation that fully meets the current requirements.
- Prefer established, well-maintained libraries over custom implementations.

## Commands

All commands run from the repo root unless noted. Package manager is **pnpm** (workspaces in `apps/*` and `packages/*`).

- `pnpm dev` runs the Astro site on port 3001, including `/files` and `/studio`.
- `pnpm build` prepares the lanyard inputs and runs Turbo. The build depends on tests and upstream builds.
- `pnpm test` runs the portfolio and Files regression tests. Use `pnpm --filter web exec vitest run <path>` for a single test.
- `pnpm build:browser` and `pnpm test:browser` build and exercise the Worker in Miniflare on port 3101.
- `pnpm check` runs Biome via Ultracite and the recommended Landmines rules via Oxlint. Run `pnpm lint` to see existing test-double warnings. Lower the allowances as you fix them. See [development](docs/development.md) for details.
- `pnpm fix` applies Biome fixes. Use the Astro Prettier plugin for `.astro` files.
- `pnpm typecheck` checks all workspaces, Astro templates and the root Playwright test project. Use `pnpm --filter <pkg> typecheck` for one workspace.
- `pnpm --filter @repo/cms typegen` regenerates Sanity types.
- `pnpm boundaries` checks package imports and dependency rules. `pnpm unused` runs Knip. Both run in `pnpm check`.
- `pnpm ui:add <name>` adds a shadcn component. Inspect changes with `--diff` before updating existing controls. Never overwrite the whole registry.
- `pnpm format:astro` formats Astro templates. Use `pnpm check:astro` for a read-only check.

## Architecture

- `apps/web` owns the Astro server, middleware, API endpoints and localized pages in `src/pages/[locale]`. Use Astro components and its official integrations. Limit hydration to interactive components that require a framework.
- `packages/files` contains the OneDrive browser in `ui`, shared types and limits in `contracts`, private code in `server` and the owner connection CLI in `scripts`. Browser code must never import the server modules.
- `packages/cms` owns Sanity schemas, Studio configuration, content queries and request-scoped reads. The Sanity Astro integration mounts Studio at `/studio`. Keep the preview token server-only. Use the published perspective for SEO.
- Keep the interactive badge, folder, music visualizer and contributions. Check their behavior on desktop, touch, keyboard and reduced motion.
- Build CMS links with `contentPath` from `@repo/config/routes`. Keep slugs raw until URL construction.
- Only published reader routes in `apps/web/src/server/reader-cache.ts` may opt into edge caching. Keep Studio, previews, redirects, Files and APIs outside that policy.
- `packages/*` are consumed as raw TypeScript source via `@repo/*` path aliases. Do not add `exports` or `main` fields or separate package builds.
- Keep Worker code compatible with Cloudflare's runtime. Use Vite to bundle client assets and workers. Use Astro's on-demand endpoints for content that changes after the build.

## Environment variables

- Use `apps/web/.env.example` for the site and `packages/cms/.env.example` for local Sanity CLI commands.
- Only public build-time settings use `PUBLIC_*`. Store credentials as Worker secrets. Keep dotenv files and `.dev.vars` out of Git.

## Generated files — do not hand-edit

Excluded from Biome in `biome.jsonc` because they are regenerated:

- `packages/design-system/components/ui`, `packages/design-system/lib`, `packages/design-system/hooks` — shadcn-generated. Use `pnpm ui:add <name>` for individual controls.
- `packages/cms/sanity.types.ts` — Sanity typegen output. Regenerate with `pnpm --filter @repo/cms typegen`.

## Deployment

Build from the repository root. Verify with `pnpm --filter web exec wrangler deploy --dry-run`.
The [development guide](docs/development.md) describes Worker deployment and runtime configuration.

## Primary references

Use [Astro’s AI guide](https://docs.astro.build/en/guides/build-with-ai/) or [Astro Docs MCP](https://mcp.docs.astro.build/mcp) for Astro 7. Check the installed adapter and [Workers Caching](https://developers.cloudflare.com/workers/cache/) before changing caching behavior. Read the installed Turbo docs under `node_modules/turbo/docs` for workspace rules. See [project skills](docs/development.md#project-skills).

## Style notes

- Use shared design-system variants and semantic theme tokens in Astro templates. Reuse generated controls in React islands.
- TypeScript: strict, `NodeNext` modules (apps use `Bundler` resolution). `@/*` = `apps/web/src/*` in the portfolio, `@repo/*` = packages.
- When adding a new shared package, use the Turborepo generator: `npx turbo gen` (loads `turbo/generators/config.ts`, templates in `turbo/generators/templates/`).
- Mirror path aliases in the relevant app’s Vitest configuration when tests use them.
