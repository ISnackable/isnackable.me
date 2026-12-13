import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

export async function portfolioStyles() {
  const requireWeb = createRequire(path.resolve("apps/web/package.json"));
  const tailwindPath = requireWeb.resolve("@tailwindcss/postcss");
  const postcss = createRequire(tailwindPath)("postcss");
  const tailwind = requireWeb("@tailwindcss/postcss");
  const stylePath = path.resolve("apps/web/src/styles.css");
  return (
    await postcss([tailwind()]).process(await readFile(stylePath, "utf8"), {
      from: stylePath,
    })
  ).css;
}
