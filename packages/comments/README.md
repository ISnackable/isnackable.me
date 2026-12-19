# Article comments

Enable Discussions and install the Giscus app on the public GitHub repository.
Copy the four `GISCUS_*` values from [Giscus](https://giscus.app) into Worker
runtime settings. No GitHub token is required. Published posts allow comments by
default. Turn off **Allow comments** on a post to hide its comment section.
This leaves the existing GitHub discussion intact.

`@repo/comments/config` validates the repository and category identifiers and
maps reader locales to widget languages. Draft previews and incomplete
configurations omit the entire section. Threads use the published Sanity
document ID so renaming a post keeps its discussion.

`apps/web/src/components/Comments.astro` includes a link to the repository’s
GitHub Discussions in the initial HTML. The lazy widget follows the active
theme. If browser storage is unavailable or the widget module fails to load,
the page removes the widget and keeps the link. A browser may also block the
remote iframe after the widget loads. The link stays available in either case.
