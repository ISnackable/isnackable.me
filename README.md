<p align="center">
  <a href="https://github.com/ISnackable">
    <img alt="ISnackable" src="https://avatars.githubusercontent.com/u/52971804?s=120" width="60" />
  </a>
</p>
<h1 align="center">ISnackable Personal Site</h1>

[![Preview of the original ISnackable site](https://raw.githubusercontent.com/ISnackable/isnackable.me/e9fb7dd91dc48a3bb67bd1fdf9bdc838db792953/next-web/public/preview.png)](https://isnackable.me/)

A multilingual portfolio, blog and résumé built with [Astro](https://astro.build/),
[Sanity](https://www.sanity.io/) and [Cloudflare Workers](https://workers.cloudflare.com/).

## Introduction

Astro serves the site from `apps/web`. Open `/studio` to edit site identity,
homepage sections, projects, posts and résumé content. The OneDrive
browser at `/files` uses `@repo/files`. A single Worker serves these routes on
one origin. Published pages use short-lived edge caching and Sanity Presentation
uses private, uncached sessions.

- [Local setup, tests, and deployment](docs/development.md)
- [Editing content in Studio](docs/content-and-pages.md)
- [Reusable content modules](docs/content-modules.md)
- [OneDrive setup](docs/files.md)

## Production setup

Connect the production dataset, set a Sanity Viewer token for Presentation,
configure [Giscus](packages/comments/README.md) and connect the OneDrive owner.
Upload one PDF per résumé language in Studio. See the [release checklist](docs/development.md#deploy-to-cloudflare-workers)
for cache invalidation, optional integrations and verification.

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
