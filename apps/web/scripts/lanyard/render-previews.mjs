// biome-ignore-all lint/performance/noAwaitInLoops: Reuse one graphics context and bound capture memory by processing frames sequentially.
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { fingerprint } from "./cache.mjs";
import { loadCaptureFonts, withCapturePage } from "./capture-browser.mjs";
import { withDeadline } from "./deadline.mjs";

async function downloadPortraits(uniqueInputs, output) {
  // Download shared artwork once. Keep capture local and surface CDN errors
  // before starting Chromium, where an HTTP error becomes a failed decode.
  const portraits = new Map();
  const portraitAssets = new Map();
  for (const { portrait } of uniqueInputs) {
    if (!portrait || portraits.has(portrait)) {
      continue;
    }
    const image = await fetch(portrait, {
      signal: AbortSignal.timeout(15_000),
    });
    if (!image.ok) {
      throw new Error(`Portrait download failed (${image.status})`);
    }
    const mime = image.headers.get("content-type") || "image/png";
    const bytes = Buffer.from(await image.arrayBuffer());
    // Serve the same public portrait from the Worker so WebGL does not
    // depend on a cross-origin image fetch during the first interaction.
    const name = `portrait-${fingerprint(portrait).slice(0, 16)}.webp`;
    await sharp(bytes).webp({ lossless: true }).toFile(path.join(output, name));
    portraitAssets.set(portrait, `/assets/lanyard/generated/${name}`);
    portraits.set(portrait, `data:${mime};base64,${bytes.toString("base64")}`);
  }

  return { portraits, portraitAssets };
}

async function saveDensities(png, width, filenamePrefix, output) {
  const images = {};
  for (const pixelRatio of [1, 2]) {
    const image = await sharp(png)
      .resize({ width: Math.round(width * pixelRatio) })
      .webp({ lossless: true })
      .toBuffer();
    const hash = createHash("sha256").update(image).digest("hex").slice(0, 16);
    const filename = `${filenamePrefix}-${pixelRatio}x-${hash}.webp`;
    await writeFile(path.join(output, filename), image);
    images[pixelRatio === 1 ? "src" : "src2x"] =
      `/assets/lanyard/generated/${filename}`;
  }

  return images;
}

async function captureFrame(
  page,
  { input, avatarUrl, layout, size, theme, pose, fov, output }
) {
  await withDeadline(
    page.evaluate(
      ({ configuration, size: dimensions }) =>
        window.captureLanyard(configuration, dimensions),
      {
        configuration: {
          dictionary: input.dictionary,
          avatarUrl,
          fov,
          isDark: theme === "dark",
          reducedMotion: pose === "rest",
        },
        size,
      }
    ),
    `Preparing ${layout}/${theme}/${pose}`
  );
  const png = await page.locator("canvas").screenshot({ omitBackground: true });

  return saveDensities(
    png,
    size.width,
    `${input.key}-${layout}-${theme}-${pose}`,
    output
  );
}

async function captureBadge(
  page,
  { input, avatarUrl, portrait, sizes, fov, output }
) {
  const preview = {
    contentKey: input.key,
    portrait,
    desktop: { light: {}, dark: {} },
    mobile: { light: {}, dark: {} },
  };

  await loadCaptureFonts(page, input);
  for (const [layout, size] of Object.entries(sizes)) {
    await page.setViewportSize({
      width: Math.ceil(size.width),
      height: Math.ceil(size.height),
    });
    for (const theme of ["light", "dark"]) {
      for (const pose of ["entrance", "rest"]) {
        preview[layout][theme][pose] = await captureFrame(page, {
          input,
          avatarUrl,
          layout,
          size,
          theme,
          pose,
          fov,
          output,
        });
      }
    }
  }

  return preview;
}

export async function renderPreviews({
  inputs,
  output,
  sizes,
  fov,
  staging,
  expectedBrowser,
}) {
  const { portraits, portraitAssets } = await downloadPortraits(inputs, output);
  const previews = {};
  await withCapturePage({ staging, expectedBrowser }, async (page) => {
    for (const input of inputs) {
      previews[input.key] = await captureBadge(page, {
        input,
        avatarUrl: portraits.get(input.portrait),
        portrait: portraitAssets.get(input.portrait),
        sizes,
        fov,
        output,
      });
    }
  });
  return previews;
}
