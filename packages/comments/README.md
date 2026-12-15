# Article comments

`@repo/comments/config` validates Giscus identifiers and maps reader locales to
widget languages. The Astro component in `apps/web/src/components/Comments.astro`
loads the web component lazily, follows the active theme and removes the section
if the browser blocks it. Threads use the published Sanity document ID so
renaming a post keeps its discussion.

Enable Discussions and install the Giscus app on the public GitHub repository.
Copy the four `GISCUS_*` values from [Giscus](https://giscus.app) into Worker
runtime settings. Enable comments on each post in Studio. Preview sessions and
incomplete configurations omit the widget. No GitHub token is required.
