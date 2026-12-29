<p align="center">
  <a href="https://github.com/ISnackable">
    <img alt="ISnackable" src="https://avatars.githubusercontent.com/u/52971804?s=120" width="60" />
  </a>
</p>
<h1 align="center">ISnackable Personal Site</h1>

[ISnackable](https://isnackable.me/) is a multilingual portfolio, blog and résumé.
One Cloudflare Worker serves the Astro site, Sanity Studio at `/studio` and
the OneDrive browser at `/files`.

## Run locally

Use Node.js 24.15 or later in the 24.x line. Run these commands from the repository root.

```sh
npm install --global "$(node -p 'require("./package.json").packageManager')"
pnpm install --frozen-lockfile
cp apps/web/.env.example apps/web/.env.local
cp packages/cms/.env.example packages/cms/.env.local
```

Set the same `PUBLIC_SANITY_PROJECT_ID` and `PUBLIC_SANITY_DATASET` in both
copies. The CMS copy is for the Sanity CLI. Choose a public dataset with
published content. The examples use `production`.
For Studio, allow `http://localhost:3001` with credentials in Sanity's CORS settings.

Run `pnpm dev` and open [the site](http://localhost:3001) or
[Studio](http://localhost:3001/studio). **Local Studio edits affect the selected
dataset, which may be live.** Use drafts to try changes. To preview them, set a
Viewer token in `apps/web/.env.local` as `SANITY_API_READ_TOKEN`, restart the
server and open [Presentation](docs/development.md#studio-and-preview) in Studio.

## Verify and deploy

Run `pnpm check`, `pnpm typecheck` and `pnpm test` before opening a pull request.
Use `pnpm format` for Prettier, or `pnpm fix` to apply Oxlint fixes as well.
Run `pnpm build` to build the Astro Worker. The badge preview is part of the page HTML.
For browser tests, run `pnpm build:browser`, install browsers once with
`pnpm exec playwright install chromium webkit`, then run `pnpm test:browser`.

- [Find the code for a feature](docs/architecture.md)
- [Follow the code and review rules](docs/code-rules.md)
- [Deploy the Sanity schema and Cloudflare Worker from GitHub Actions](docs/development.md#deploy-to-cloudflare-workers)
- [Deploy the Sanity Blueprint manually](docs/development.md#deploy-the-sanity-blueprint-manually)
- [Configure production settings](docs/development.md#production-configuration) and [verify a release](docs/development.md#verify-and-recover-a-release)
- [Connect OneDrive and verify public downloads](docs/files.md)

## Authors

👤 ISnackable · [@ISnackable](https://github.com/ISnackable)

## License

Copyright © ISnackable and contributors.

Original project code is licensed under the [GNU General Public License v3.0](LICENSE).
Third-party code retains its original terms, including next-forge,
[shadcn/ui](https://github.com/shadcn-ui/ui), ogimagecn, the EasyUI notices
in the adapted components, and the [React Bits Folder](packages/design-system/components/Folder.tsx).
The collage artwork is included with permission.

## References

- Design inspired by [Yan Liu’s portfolio](https://www.awwwards.com/sites/yan-liu-portfolio).
- [next-forge](https://github.com/vercel/next-forge)
- [Sanity for Astro](https://github.com/sanity-io/sanity-astro)
- [Astro on Cloudflare](https://docs.astro.build/en/guides/integrations-guide/cloudflare/)
