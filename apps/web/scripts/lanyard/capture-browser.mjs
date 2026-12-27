import { access, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import chromium from "@sparticuz/chromium";
import { chromium as playwright } from "playwright-core";
import { withDeadline } from "./deadline.mjs";

const require = createRequire(import.meta.url);
const FONT_FILE = /^[a-z0-9-]+\.woff2?$/;
const fonts = new Map(
  ["arimo", "noto-sans-jp", "noto-sans-sc"].map((font) => [
    font,
    path.dirname(require.resolve(`@fontsource/${font}/package.json`)),
  ])
);

async function startAssetServer() {
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://localhost");
      if (url.pathname === "/") {
        response.setHeader("Content-Type", "text/html; charset=utf-8");
        response.end(
          '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:transparent}canvas{display:block}</style><canvas></canvas>'
        );
        return;
      }
      const [, kind, name, filename] = url.pathname.split("/");
      if (kind === "fonts" && fonts.has(name) && FONT_FILE.test(filename)) {
        response.setHeader("Content-Type", "font/woff2");
        response.end(
          await readFile(path.join(fonts.get(name), "files", filename))
        );
        return;
      }
      response.writeHead(404).end();
    } catch (error) {
      response.writeHead(500).end(String(error));
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  return server;
}
async function launchBrowser() {
  const launchOptions = { headless: true };
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    launchOptions.executablePath =
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  } else if (process.platform === "linux") {
    launchOptions.executablePath = await chromium.executablePath();
    launchOptions.args = chromium.args;
  } else {
    const macChrome =
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
    try {
      await access(playwright.executablePath());
    } catch {
      await access(macChrome).catch(() => {
        throw new Error(
          "Install the capture browser with pnpm exec playwright install chromium, or set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH."
        );
      });
      launchOptions.executablePath = macChrome;
    }
  }
  launchOptions.args = [
    ...(launchOptions.args ?? []),
    "--enable-webgl",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ];
  return playwright.launch(launchOptions);
}

/** Keep one browser and GPU context for all captures, closing both on failure. */
export async function withCapturePage({ staging, expectedBrowser }, capture) {
  const server = await startAssetServer();
  let browser;
  try {
    browser = await launchBrowser();
    const origin = `http://127.0.0.1:${server.address().port}`;
    const actualBrowser = browser.version();
    if (
      process.platform === "linux" &&
      actualBrowser.split(".")[0] !== expectedBrowser.split(".")[0]
    ) {
      throw new Error(
        `Lanyard capture launched Chromium ${actualBrowser}, while playwright-core expects ${expectedBrowser}. Update the capture dependencies together.`
      );
    }
    console.info(
      `Lanyard: capture browser ${actualBrowser} (${process.platform}/${process.arch}).`
    );
    const context = await browser.newContext({ deviceScaleFactor: 2 });
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    await page.goto(origin);
    await page.addScriptTag({ path: path.join(staging, "capture.mjs") });

    await capture(page);
  } finally {
    await browser?.close();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

async function readFontCss(family, weight) {
  const css = await readFile(
    path.join(fonts.get(family), `${weight}.css`),
    "utf8"
  );
  return css
    .replace(/font-family: '[^']+';/g, "font-family: 'Arial';")
    .replaceAll("url(./files/", `url(/fonts/${family}/`);
}

export async function loadCaptureFonts(page, input) {
  // Alias build-only fonts to Arial. Arimo has Arial-compatible Latin
  // metrics. Noto supplies CJK glyphs missing from headless Linux images.
  const families =
    input.locale === "ja"
      ? ["noto-sans-sc", "noto-sans-jp", "arimo"]
      : ["noto-sans-jp", "noto-sans-sc", "arimo"];

  const styles = await Promise.all(
    families.flatMap((family) =>
      [400, 700].map((weight) => readFontCss(family, weight))
    )
  );
  await page.evaluate((fontCss) => {
    document.querySelector("#capture-fonts")?.remove();
    const style = document.createElement("style");
    style.id = "capture-fonts";
    style.textContent = fontCss;
    document.head.appendChild(style);
  }, styles.join("\n"));
  const text = JSON.stringify(input.dictionary);
  await withDeadline(
    page.evaluate(async (value) => {
      await Promise.all(
        [400, 700].map((weight) =>
          document.fonts.load(`${weight} 24px Arial`, value)
        )
      );
      await document.fonts.ready;
    }, text),
    "Loading capture fonts"
  );
}
