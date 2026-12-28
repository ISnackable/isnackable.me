import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { findPackageJSON } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundleBrowser } from "../bundle-browser.ts";
import {
  LANYARD_HERO_FOV,
  LANYARD_PREVIEW_SIZES,
  LANYARD_PREVIEW_VERSION,
} from "../../src/components/home/lanyard/preview.ts";
import { fingerprint, restoreCapture } from "./cache.mjs";
import { renderPreviews } from "./render-previews.mjs";

async function packageVersion(name) {
  const manifest = findPackageJSON(name, import.meta.url);
  if (!manifest) {
    throw new Error(`Cannot locate capture dependency ${name}`);
  }
  return JSON.parse(await readFile(manifest, "utf8")).version;
}

const appRoot = fileURLToPath(new URL("../../", import.meta.url));

/** Publish the manifest and images only after every frame has been captured. */
export async function generatePreviews(inputs, { smoke = false } = {}) {
  const manifestRoot = path.join(
    appRoot,
    smoke ? ".cache/lanyard-smoke" : "generated/lanyard"
  );
  const assetRoot = smoke
    ? path.join(manifestRoot, "assets")
    : path.join(appRoot, "public/assets/lanyard/generated");
  await mkdir(manifestRoot, { recursive: true });
  const staging = await mkdtemp(path.join(manifestRoot, ".capture-"));

  try {
    const { script: captureScript } = await bundleBrowser(
      "scripts/lanyard/capture.ts"
    );
    const uniqueInputs = [
      ...new Map(inputs.map((input) => [input.key, input])).values(),
    ];
    const sourceFiles = [
      "scripts/lanyard/generate.mjs",
      "scripts/lanyard/render-previews.mjs",
      "scripts/lanyard/capture-browser.mjs",
    ];
    const modules = [
      "vite",
      "playwright-core",
      "sharp",
      "@fontsource/arimo",
      "@fontsource/noto-sans-jp",
      "@fontsource/noto-sans-sc",
    ];
    const captureKey = fingerprint({
      inputs: uniqueInputs.map(({ key, locale }) => ({ key, locale })),
      captureScript,
      sizes: LANYARD_PREVIEW_SIZES,
      source: await Promise.all(
        sourceFiles.map((file) => readFile(path.join(appRoot, file), "utf8"))
      ),
      versions: await Promise.all(modules.map(packageVersion)),
      platform: process.platform,
      architecture: process.arch,
      browser: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ?? "default",
    });
    const cachedDirectory = path.join(
      appRoot,
      ".cache/lanyard-previews",
      captureKey
    );
    let manifest = {
      version: LANYARD_PREVIEW_VERSION,
      captureKey,
      previews: {},
    };
    const output = path.join(staging, "assets");
    await mkdir(output);

    const restored = smoke
      ? undefined
      : await restoreCapture(cachedDirectory, captureKey, output);
    if (restored) {
      manifest = restored;
    }
    if (!restored && uniqueInputs.length) {
      manifest.previews = await renderPreviews({
        inputs: uniqueInputs,
        output,
        sizes: LANYARD_PREVIEW_SIZES,
        fov: LANYARD_HERO_FOV,
        captureScript,
      });
    }
    if (!(restored || smoke)) {
      await mkdir(cachedDirectory, { recursive: true });
      await cp(output, path.join(cachedDirectory, "assets"), {
        recursive: true,
      });
      await writeFile(
        path.join(cachedDirectory, "previews.json"),
        JSON.stringify(manifest)
      );
    }
    await writeFile(
      path.join(staging, "previews.json"),
      JSON.stringify(manifest)
    );
    await mkdir(path.dirname(assetRoot), { recursive: true });
    await rm(assetRoot, { recursive: true, force: true });
    await rename(output, assetRoot);
    await rename(
      path.join(staging, "previews.json"),
      path.join(manifestRoot, "previews.json")
    );
    console.info(
      `Lanyard: ${restored ? "reused" : "generated"} ${uniqueInputs.length * 16} preview images for ${uniqueInputs.length} unique badge(s).`
    );
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
