import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const build = new URL("../.next/", import.meta.url);
const prerender = JSON.parse(
  readFileSync(new URL("prerender-manifest.json", build), "utf8")
);
const notFound = prerender.routes["/_not-found"];
assert.ok(
  notFound?.initialStatus === 404 &&
    notFound.compute === "static" &&
    notFound.initialRevalidateSeconds === false,
  "The global 404 must be fully prerendered without revalidation."
);

const routes = JSON.parse(
  readFileSync(new URL("routes-manifest.json", build), "utf8")
);
const missingPaths = Object.entries(prerender.routes)
  .filter(([, route]) => route.srcRoute === "/[locale]")
  .flatMap(([localePath]) => {
    const path = `${localePath}/__unmatched-portfolio-route__`;
    return [path, `${path}/child`];
  });
assert.ok(missingPaths.length, "Expected prerendered locale homepages.");

for (const { page, regex } of routes.dynamicRoutes) {
  const matcher = new RegExp(regex);
  const match = missingPaths.find((path) => matcher.test(path));
  assert.equal(
    match,
    undefined,
    `Dynamic route ${page} takes precedence over the global 404 at ${match}.`
  );
}

console.info("Verified the static 404 and its unmatched locale paths.");
