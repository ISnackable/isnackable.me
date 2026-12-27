import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { createRequire, findPackageJSON } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "tsup";
import { fingerprint, restoreCapture } from "./cache.mjs";
import { prepareInputs, readInputs } from "./inputs.mjs";
import { renderPreviews } from "./render-previews.mjs";

async function packageVersion(name) {
  const manifest = findPackageJSON(name, import.meta.url);
  if (!manifest) {
    throw new Error(`Cannot locate capture dependency ${name}`);
  }
  return JSON.parse(await readFile(manifest, "utf8")).version;
}

const appRoot = fileURLToPath(new URL("../../", import.meta.url));
const require = createRequire(import.meta.url);
const smoke = process.argv.includes("--smoke");
const manifestRoot = path.join(
  appRoot,
  smoke ? ".cache/lanyard-smoke" : "generated/lanyard"
);
const assetRoot = smoke
  ? path.join(manifestRoot, "assets")
  : path.join(appRoot, "public/assets/lanyard/generated");
await mkdir(manifestRoot, { recursive: true });
const staging = await mkdtemp(path.join(manifestRoot, ".capture-"));

async function loadCaptureInputs() {
  if (smoke) {
    const fixture = await import("../../__tests__/fixtures/lanyard-data.ts");
    return {
      inputs: [
        {
          key: "smoke",
          locale: "ja",
          portrait: fixture.fixturePortrait,
          dictionary: fixture.fixtureDictionary,
        },
      ],
    };
  }
  if (!process.env.TURBO_HASH) {
    return prepareInputs();
  }
  return readInputs().catch((cause) => {
    throw new Error(
      "Run pnpm build to prepare the CMS inputs before Turbo starts.",
      { cause }
    );
  });
}

try {
  const expectedBrowser = require(
    path.join(
      path.dirname(require.resolve("playwright-core/package.json")),
      "browsers.json"
    )
  ).browsers.find((entry) => entry.name === "chromium").browserVersion;
  const expectedMajor = expectedBrowser.split(".")[0];
  const bundledBrowser = await packageVersion("@sparticuz/chromium");
  if (bundledBrowser.split(".")[0] !== expectedMajor) {
    throw new Error(
      `Lanyard capture dependencies need the same Chromium major. playwright-core expects ${expectedBrowser}, while @sparticuz/chromium bundles ${bundledBrowser}.`
    );
  }

  const options = {
    config: false,
    platform: "node",
    format: ["cjs"],
    splitting: false,
    target: "node22",
    tsconfig: path.join(appRoot, "tsconfig.json"),
    outDir: staging,
    outExtension: () => ({ js: ".cjs" }),
    silent: true,
    noExternal: [/^@repo\//],
  };
  await build({
    ...options,
    entry: {
      preset: path.join(appRoot, "src/components/home/lanyard/preview.ts"),
    },
  });
  const {
    LANYARD_HERO_FOV,
    LANYARD_PREVIEW_VERSION,
    LANYARD_PREVIEW_SIZES,
  } = require(path.join(staging, "preset.cjs"));

  const snapshot = await loadCaptureInputs();
  const uniqueInputs = [
    ...new Map(snapshot.inputs.map((input) => [input.key, input])).values(),
  ];
  const sourceFiles = [
    "scripts/lanyard/generate.mjs",
    "scripts/lanyard/render-previews.mjs",
    "scripts/lanyard/capture-browser.mjs",
    "scripts/lanyard/capture.ts",
    "src/components/home/lanyard/renderer.ts",
    "src/components/home/lanyard/pointer.ts",
    "src/components/home/lanyard/scene.ts",
    "src/components/home/lanyard/textures.ts",
    "src/components/home/lanyard/geometry.ts",
    "src/components/home/lanyard/strap.ts",
    "src/components/home/lanyard/protocol.ts",
    "src/components/home/lanyard/simulation.ts",
    "src/components/home/lanyard/content.ts",
    "src/components/home/lanyard/preview.ts",
  ];
  const modules = [
    "three",
    "playwright-core",
    "@sparticuz/chromium",
    "sharp",
    "@fontsource/arimo",
    "@fontsource/noto-sans-jp",
    "@fontsource/noto-sans-sc",
  ];
  const captureKey = fingerprint({
    inputs: uniqueInputs.map(({ key, locale }) => ({ key, locale })),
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
  let manifest = { version: LANYARD_PREVIEW_VERSION, captureKey, previews: {} };
  const output = path.join(staging, "assets");
  await mkdir(output);

  const restored = smoke
    ? undefined
    : await restoreCapture(cachedDirectory, captureKey, output);
  if (restored) {
    manifest = restored;
  }
  if (!restored && uniqueInputs.length) {
    await build({
      ...options,
      platform: "browser",
      format: ["iife"],
      target: "es2022",
      outExtension: () => ({ js: ".mjs" }),
      entry: { capture: path.join(appRoot, "scripts/lanyard/capture.ts") },
      noExternal: [/.*/],
      minify: true,
    });

    manifest.previews = await renderPreviews({
      inputs: uniqueInputs,
      output,
      sizes: LANYARD_PREVIEW_SIZES,
      fov: LANYARD_HERO_FOV,
      staging,
      expectedBrowser,
    });
  }
  if (!(restored || smoke)) {
    await mkdir(cachedDirectory, { recursive: true });
    await cp(output, path.join(cachedDirectory, "assets"), { recursive: true });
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
