# AGENTS.md

Repo-specific guidance for AI agents working in this project. Read this before editing.

## Implementation priorities

- Follow the [code and review rules](docs/code-rules.md), including the production bans and scoped test exceptions.
- Do not add or retain backwards-compatibility paths.
- Choose the simplest implementation that fully meets the current requirements.
- Prefer established, well-maintained libraries over custom implementations.

## Commands

All commands run from the repo root unless noted. Package manager is **pnpm** (workspaces in `apps/*` and `packages/*`).

- `pnpm dev` runs the Astro site on port 3001, including `/files` and `/studio`.
- Run `pnpm exec playwright install chromium webkit` before the first build or browser test. `pnpm build` runs Astro, including the lanyard preview hook. Run tests separately.
- `pnpm test` runs the workspace tests. Use `pnpm --filter web exec vitest run <path>` for a single test.
- `pnpm build:browser` and `pnpm test:browser` build and exercise the Worker in Miniflare on port 3101.
- `pnpm check` runs Prettier, type-aware Oxlint with Cloudflare and Landmines, Turbo boundaries and Knip. `pnpm lint` runs just Astro sync and Oxlint. Lower the warning cap and remove per-file allowances as you fix them.
- `pnpm fix` applies Oxlint fixes and formats the workspace. `pnpm format` runs only Prettier, including the official Astro plugin.
- `pnpm typecheck` checks all workspaces, Astro templates and the root Playwright test project. Use `pnpm --filter <pkg> typecheck` for one workspace.
- `pnpm --filter @repo/cms typegen` regenerates Sanity types.
- `pnpm unused` checks the workspace and separately flags production files referenced only by tests.
- `pnpm ui:add <name>` adds a shadcn component. Inspect changes with `--diff` before updating existing controls. Never overwrite the whole registry.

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

Keep the exclusions in `.prettierignore` and `oxlint.config.ts` in sync for these generated files.

- `packages/design-system/components/ui`, `packages/design-system/lib` — shadcn-generated. Use `pnpm ui:add <name>` for individual controls.
- `packages/cms/sanity.types.ts` — Sanity typegen output. Regenerate with `pnpm --filter @repo/cms typegen`.

## Deployment

Run `pnpm build` at the root or `pnpm exec cf build` in `apps/web`. Both use Astro’s build hook. Verify at the root with `pnpm --filter web exec cf deploy --dry-run --prebuilt`.
The [development guide](docs/development.md) describes Worker deployment and runtime configuration.

## Primary references

Use [Astro’s AI guide](https://docs.astro.build/en/guides/build-with-ai/) or [Astro Docs MCP](https://mcp.docs.astro.build/mcp) for Astro 7. Check the installed adapter and [Workers Caching](https://developers.cloudflare.com/workers/cache/) before changing caching behavior. Read the installed Turbo docs under `node_modules/turbo/docs` for workspace rules. Restore the pinned project skills with `pnpm exec skills install --agent codex --frozen-lockfile`.

## Style notes

- Use shared design-system variants and semantic theme tokens in Astro templates. Reuse generated controls in React islands.
- Use strict TypeScript with `NodeNext` modules and `Bundler` resolution in the app. The app maps `@/*` to `apps/web/src/*` and `@repo/*` to packages.
- Mirror path aliases in the relevant app’s Vitest configuration when tests use them.
