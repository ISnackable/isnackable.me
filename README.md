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
homepage sections, projects, posts and résumé content. The optional OneDrive
browser at `/files` uses the source in `apps/app`. Both share the same Worker
and the packages in `packages/`.

- [Local setup, tests, and deployment](docs/development.md)
- [Editing content in Studio](docs/content-and-pages.md)
- [Reusable content modules](docs/content-modules.md)
- [Optional OneDrive setup](docs/files.md)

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
