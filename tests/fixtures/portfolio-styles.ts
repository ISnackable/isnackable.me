import { glob, readFile } from "node:fs/promises";
import path from "node:path";
import { getWorkerAssetsDir } from "@cloudflare/build-output-utils";

/** Exercise the CSS emitted by the same Vite build that serves the portfolio. */
export async function portfolioStyles() {
  for await (const file of glob(
    path.join(getWorkerAssetsDir("apps/web"), "_astro/*.css")
  )) {
    const css = await readFile(file, "utf8");
    if (css.includes("--hero-folder-front-top:")) {
      return css;
    }
  }
  throw new Error("Missing portfolio CSS. Run pnpm build:browser first.");
}
