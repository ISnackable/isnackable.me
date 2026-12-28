import { writeFile } from "node:fs/promises";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { fixturePortrait } from "../../apps/web/__tests__/fixtures/lanyard-data";
import { lanyardMarkup } from "../../apps/web/__tests__/render-lanyard";
import { bundleLanyard } from "../fixtures/lanyard-bundle";

let clientBundle: string;
let workerBundle: string;
let clientStyles: string;
let markup: Awaited<ReturnType<typeof lanyardMarkup>>;
const PORTRAIT_IMAGE = fixturePortrait.split(",")[1];
const ORIGINAL_TEXT = /Alex.*Access Profile/;
const UPDATED_TEXT = /Updated identity.*Updated back/;

test.beforeAll(async () => {
  markup = await lanyardMarkup();
  ({ clientBundle, clientStyles, workerBundle } = await bundleLanyard());
});

// Read the area occupied by the back title. It is blank on the front, so this
// verifies the actual rendered side rather than just observing pointer events.
async function renderedCard(canvas: Locator, outputPath?: string) {
  const png = (
    await canvas.screenshot({ omitBackground: true, path: outputPath })
  ).toString("base64");
  return canvas.evaluate(
    async (element, { data }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const sample = document.createElement("canvas");
      sample.width = image.width;
      sample.height = image.height;
      const ctx = sample.getContext("2d");
      if (!ctx) {
        throw new Error("Canvas 2D is unavailable");
      }
      ctx.drawImage(image, 0, 0);
      const height = element.clientHeight;
      const viewHeight = 60 * Math.tan((11 * Math.PI) / 360);
      const cardHeight = (2.25 / viewHeight) * height;
      const cardWidth = (1.611_940_3 / viewHeight) * height;
      const left = (element.clientWidth - cardWidth) / 2;
      const top = height * 0.37;
      const scale = image.width / element.clientWidth;
      const pixels = ctx.getImageData(
        Math.round((left + cardWidth * 0.1) * scale),
        Math.round((top + cardHeight * 0.14) * scale),
        Math.round(cardWidth * 0.58 * scale),
        Math.round(cardHeight * 0.13 * scale)
      ).data;
      const dark = document.documentElement.classList.contains("dark");
      let ink = 0;
      for (let index = 0; index < pixels.length; index += 4) {
        if (
          (dark ? pixels[index] > 160 : pixels[index] < 180) &&
          Math.abs(pixels[index] - pixels[index + 1]) < 20
        ) {
          ink++;
        }
      }
      const full = ctx.getImageData(0, 0, image.width, image.height).data;
      const row = Math.round((top + cardHeight * 0.5) * scale);
      const column = Math.round((left + cardWidth * 0.25) * scale);
      const xs: number[] = [];
      const ys: number[] = [];
      for (let x = 0; x < image.width; x++) {
        if (full[(row * image.width + x) * 4 + 3] > 128) {
          xs.push(x);
        }
      }
      for (let y = 0; y < image.height; y++) {
        if (full[(y * image.width + column) * 4 + 3] > 128) {
          ys.push(y);
        }
      }
      // Sample inside the rounded end, away from the border and the text.
      const pill = ctx.getImageData(
        Math.round((left + cardWidth * (110 / 716)) * scale),
        Math.round((top + cardHeight * 0.743) * scale),
        1,
        1
      ).data;
      const avatar = ctx.getImageData(
        Math.round((left + cardWidth * (178 / 716)) * scale),
        Math.round((top + cardHeight * 0.243) * scale),
        1,
        1
      ).data;
      // Compare adjacent pixels across the two lines of the name. Blurring a
      // stroke spreads the same contrast across more, smaller gradients.
      const firstX = Math.round((left + cardWidth * 0.09) * scale);
      const lastX = Math.round((left + cardWidth * 0.9) * scale);
      const firstY = Math.round((top + cardHeight * 0.42) * scale);
      const lastY = Math.round((top + cardHeight * 0.62) * scale);
      let contrast = 0;
      let energy = 0;
      for (let y = firstY; y < lastY; y++) {
        for (let x = firstX; x < lastX; x++) {
          const i = (y * image.width + x) * 4;
          const difference = Math.abs(full[i] - full[i + 4]);
          contrast += difference;
          energy += difference * difference;
        }
      }
      // Ignore transparent pixels and check the weave inside the strap.
      const strapRow = Math.round(image.height * 0.15);
      const strap = [];
      for (let x = 0; x < image.width; x++) {
        const i = (strapRow * image.width + x) * 4;
        if (full[i + 3] === 255) {
          strap.push(full[i]);
        }
      }
      const threads = strap.slice(1, -1);
      const pixelsPerCssPixel =
        image.width / element.getBoundingClientRect().width;
      return {
        ink,
        nameSharpness: energy / Math.max(1, contrast),
        weaveContrast: Math.max(...threads) - Math.min(...threads),
        avatar: Array.from(avatar.slice(0, 3)),
        pill: Array.from(pill.slice(0, 3)),
        left: xs[0] / pixelsPerCssPixel,
        top: ys[0] / pixelsPerCssPixel,
        width: ((xs.at(-1) ?? 0) - xs[0] + 1) / pixelsPerCssPixel,
        height: ((ys.at(-1) ?? 0) - ys[0] + 1) / pixelsPerCssPixel,
      };
    },
    { data: png }
  );
}

async function titleInk(canvas: Locator) {
  return (await renderedCard(canvas)).ink;
}

async function mountFixture(
  page: Page,
  isMobile: boolean,
  {
    holdFrame = false,
    failWorker = false,
    captureText = true,
    startupDelay = 0,
    reducedMotion = true,
    initialPortrait,
    portraitGate,
    portraitError = false,
    frameJitter = false,
    offscreen = false,
  }: {
    holdFrame?: boolean;
    failWorker?: boolean;
    captureText?: boolean;
    startupDelay?: number;
    reducedMotion?: boolean;
    initialPortrait?: "portrait" | "vector";
    portraitGate?: Promise<void>;
    portraitError?: boolean;
    frameJitter?: boolean;
    offscreen?: boolean;
  } = {}
) {
  // Serve a single document. Replacing it with setContent after navigation
  // breaks native pointer capture in Chromium 158.
  const width = isMobile ? 250 : 360;
  const height = isMobile ? 360 : 820;
  const html = `<!doctype html><html class="light" style="touch-action:manipulation"><head><meta charset="utf-8"><link rel="icon" href="data:,">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style>body{margin:0;background:transparent}nav{min-height:40px;display:flex;flex-wrap:wrap}
    #lanyard-fixture{margin-top:${offscreen ? "120vh" : "0"}}
    .lanyard-host{width:${width}px;height:${height}px;transform:scale(${isMobile ? 1.38 : 1});transform-origin:top left}
    ${clientStyles}
    </style>
    </head><body><button id="startup-action" style="position:fixed;right:0;bottom:0" onclick="this.textContent='Clicked'">Outside control</button><div id="lanyard-fixture"><nav></nav><div class="lanyard-host">${markup[initialPortrait ?? "plain"]}</div></div></body></html>`;
  await page.context().route("https://lanyard.test/**", async (route) => {
    if (route.request().url() === "https://lanyard.test/portrait.png") {
      await portraitGate;
      return route.fulfill({
        status: portraitError ? 500 : 200,
        contentType: "image/png",
        body: portraitError ? "" : Buffer.from(PORTRAIT_IMAGE, "base64"),
      });
    }
    const { pathname } = new URL(route.request().url());
    if (pathname === "/portrait.svg") {
      return route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><rect width="20" height="20" fill="red"/></svg>',
      });
    }
    if (pathname === "/stalled.png") {
      return;
    }
    if (pathname === "/") {
      return route.fulfill({ contentType: "text/html", body: html });
    }
    return route.fulfill({ status: 404 });
  });
  await page.emulateMedia({
    reducedMotion: reducedMotion ? "reduce" : "no-preference",
  });
  await page.goto("https://lanyard.test/", { waitUntil: "domcontentloaded" });
  // Initialize Playwright's injected selector/actionability engine before the
  // worker heartbeat. Its first compilation under CPU throttling is test
  // tooling, not lanyard startup, and otherwise contaminates this measurement.
  await page.locator("#startup-action").click({ trial: true });
  await page.evaluate(
    ({
      source,
      holdFrame,
      startupDelay: delay,
      frameJitter: jitter,
      failWorker: unavailable,
      captureText: observeText,
    }) => {
      const prefix = observeText
        ? `const fillText = OffscreenCanvasRenderingContext2D.prototype.fillText;
      OffscreenCanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
        postMessage({type:"fixture-text", text, color:String(this.fillStyle)});
        return fillText.call(this, text, ...args);
      };`
        : "";
      const url = URL.createObjectURL(
        new Blob(
          [
            `globalThis.__fixtureStartupDelay=${delay};globalThis.__fixtureFrameJitter=${jitter};globalThis.__fixtureJitterIndex=0;`,
            prefix,
            source,
          ],
          { type: "text/javascript" }
        )
      );
      Object.assign(globalThis, {
        __lanyardWorkerUrl: url,
      });
      if (!observeText) {
        new PerformanceObserver((list) => {
          document.body.dataset.longTasks = JSON.stringify([
            ...JSON.parse(document.body.dataset.longTasks ?? "[]"),
            ...list.getEntries().map((entry) => ({
              start: entry.startTime,
              duration: entry.duration,
              name: entry.name,
            })),
          ]);
        }).observe({ type: "longtask", buffered: true });
      }
      const OriginalWorker = window.Worker;
      window.Worker = class extends OriginalWorker {
        constructor(script: string | URL, options?: WorkerOptions) {
          if (unavailable) {
            throw new Error("Worker unavailable in this fixture");
          }
          const began = performance.now();
          let previous = began;
          let maximum = 0;
          let completed = false;
          let heartbeat = 0;
          const beat = () => {
            const now = performance.now();
            if (now - previous > maximum) {
              maximum = now - previous;
              document.body.dataset.gapStart = String(previous);
              document.body.dataset.gapEnd = String(now);
            }
            previous = now;
            if (!completed) {
              heartbeat = requestAnimationFrame(beat);
            }
          };
          heartbeat = requestAnimationFrame(beat);
          super(script, options);
          document.body.dataset.workerBegan = String(began);
          document.body.dataset.workerConstructed = String(performance.now());
          document.body.dataset.workerStarted = "true";
          document.body.dataset.workerCount = String(
            Number(document.body.dataset.workerCount ?? 0) + 1
          );
          this.addEventListener("error", (event) => {
            document.body.dataset.workerError =
              event.message || "worker script error";
          });
          this.addEventListener("message", (event) => {
            const { data } = event;
            if (holdFrame && data.type === "ready") {
              event.stopImmediatePropagation();
              document.body.dataset.frameHeld = "true";
              document.addEventListener(
                "release-frame",
                () => {
                  holdFrame = false;
                  this.dispatchEvent(new MessageEvent("message", { data }));
                },
                { once: true }
              );
              return;
            }
            if (data.type === "fixture-sleep") {
              document.body.dataset.sleepCount = String(
                Number(document.body.dataset.sleepCount ?? 0) + 1
              );
            }
            if (data.type === "fixture-release") {
              document.body.dataset.releaseY = String(data.y);
              document.body.dataset.releasedAt = String(performance.now());
              document.body.dataset.releaseCount = String(
                Number(document.body.dataset.releaseCount ?? 0) + 1
              );
            }
            if (data.type === "fixture-pose") {
              document.body.dataset.poseY = String(data.y);
            }
            if (data.type === "fixture-metrics") {
              document.body.dataset.rendererStats = JSON.stringify(data.data);
            }
            if (data.type === "error") {
              document.body.dataset.workerError = data.message ?? "unknown";
            }
            if (data.type === "ready" && !completed) {
              completed = true;
              document.body.dataset.readyAt = String(performance.now());
              maximum = Math.max(maximum, performance.now() - previous);
              cancelAnimationFrame(heartbeat);
              document.body.dataset.workerReady = "true";
              document.body.dataset.startupMaxGap = String(maximum);
              document.body.dataset.startupElapsed = String(
                performance.now() - began
              );
            }
            if (data.type !== "fixture-text") {
              return;
            }
            document.body.dataset.badgeText = JSON.stringify([
              ...JSON.parse(document.body.dataset.badgeText ?? "[]"),
              data.text,
            ]);
            document.body.dataset.badgeInk = data.color;
          });
        }
      };
      const terminate = window.Worker.prototype.terminate;
      window.Worker.prototype.terminate = function () {
        document.body.dataset.workerTerminated = String(
          Number(document.body.dataset.workerTerminated ?? 0) + 1
        );
        terminate.call(this);
      };
    },
    {
      source: workerBundle,
      holdFrame,
      startupDelay,
      frameJitter,
      failWorker,
      captureText,
    }
  );
  await page.addScriptTag({ content: clientBundle });
}

test("the badge drags, flips on a tap or keyboard activation and follows themes", async ({
  page,
  isMobile,
}, testInfo) => {
  test.slow();
  const errors: string[] = [];
  const requests: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  page.on("request", (request) => requests.push(request.url()));
  const width = isMobile ? 250 * 1.38 : 360;
  const height = isMobile ? 360 * 1.38 : 820;
  await mountFixture(page, isMobile);
  const badge = page.locator("lanyard-badge");
  const canvas = badge.locator("canvas");
  await expect(canvas).toBeVisible();
  await expect(badge).toHaveAttribute("data-state", "live", {
    timeout: 15_000,
  });
  await expect(page.locator("body")).not.toHaveAttribute("data-worker-error");
  await expect(page.locator("body")).toHaveAttribute(
    "data-worker-ready",
    "true"
  );
  await expect(page.locator("body")).toHaveAttribute(
    "data-badge-text",
    ORIGINAL_TEXT
  );
  const stats = await page.locator("body").getAttribute("data-renderer-stats");
  await writeFile(testInfo.outputPath("renderer-stats.json"), stats ?? "{}");
  const resources = JSON.parse(stats ?? "{}");
  // The face texture tracks the physical card instead of reaching 2K on phones.
  expect(
    Math.max(resources.faceWidth, resources.faceHeight)
  ).toBeLessThanOrEqual(isMobile ? 768 : 1152);
  expect(resources.calls).toBeLessThanOrEqual(9);
  expect(resources.geometries).toBeLessThanOrEqual(6);
  expect(resources.textures).toBeLessThanOrEqual(7);
  expect(resources.pixelRatio).toBeLessThanOrEqual(2);
  expect(resources.antialias).toBe(true);
  const front = await renderedCard(
    canvas,
    testInfo.outputPath("lanyard-front.png")
  );
  expect(front.ink).toBeLessThan(20);
  expect(front.pill).toEqual([245, 245, 245]);
  const viewHeight = 60 * Math.tan((11 * Math.PI) / 360);
  expect(
    Math.abs(front.width - (1.611_940_3 / viewHeight) * height)
  ).toBeLessThan(2);
  expect(Math.abs(front.height - (2.25 / viewHeight) * height)).toBeLessThan(2);
  expect(Math.abs(front.left + front.width / 2 - width / 2)).toBeLessThan(1);
  expect(Math.abs(front.top - (isMobile ? 184 : 302))).toBeLessThan(3);
  const bounds = await canvas.boundingBox();
  if (!bounds) {
    throw new Error("Badge canvas has no dimensions");
  }
  const center = {
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height * 0.55,
  };
  const clickCard = () =>
    isMobile
      ? page.touchscreen.tap(center.x, center.y)
      : page.mouse.click(center.x, center.y);
  await page.mouse.move(center.x, center.y);
  await expect(canvas).toHaveCSS("cursor", "pointer");
  await page.mouse.down();
  await page.mouse.move(center.x + 30, center.y + 20, { steps: 5 });
  await expect(canvas).toHaveCSS("cursor", "grabbing");
  await expect
    .poll(async () => (await renderedCard(canvas)).left - front.left)
    .toBeGreaterThan(15);
  await page.mouse.up();
  await expect
    .poll(async () => Math.abs((await renderedCard(canvas)).left - front.left))
    .toBeLessThan(1);
  expect(await titleInk(canvas)).toBeLessThan(20);

  const flip = page.getByRole("button", { name: "Alex" });
  // Confirm that a canceled drag releases the captured pointer without flipping.
  await flip.evaluate((button) => {
    button.addEventListener(
      "gotpointercapture",
      (event) => {
        button.dataset.pointerId = String((event as PointerEvent).pointerId);
      },
      { once: true }
    );
  });
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x - 30, center.y);
  await expect(canvas).toHaveCSS("cursor", "grabbing");
  const pointerId = await flip.evaluate((button) =>
    Number(button.dataset.pointerId)
  );
  expect(Number.isInteger(pointerId)).toBe(true);
  const hasCapture = () =>
    flip.evaluate((button, id) => button.hasPointerCapture(id), pointerId);
  expect(await hasCapture()).toBe(true);
  await flip.evaluate((button, id) => {
    button.dispatchEvent(
      new PointerEvent("pointercancel", { bubbles: true, pointerId: id })
    );
  }, pointerId);
  expect(await hasCapture()).toBe(false);
  await expect(canvas).not.toHaveCSS("cursor", "grabbing");
  await page.mouse.up();
  await expect
    .poll(async () => Math.abs((await renderedCard(canvas)).left - front.left))
    .toBeLessThan(1);
  await expect(flip).toHaveAttribute("aria-pressed", "false");
  await flip.press("Enter");
  await expect(flip).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => titleInk(canvas)).toBeGreaterThan(30);
  await flip.press("Space");
  await expect(flip).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => titleInk(canvas)).toBeLessThan(20);

  await clickCard();
  await expect.poll(() => titleInk(canvas)).toBeGreaterThan(30);
  // The back must remain readable once rotation settles; depth fighting used
  // to erase portions of the text after a successful initial flip.
  await canvas.screenshot({
    path: testInfo.outputPath("lanyard-back.png"),
    omitBackground: true,
  });
  for (let frame = 0; frame < 3; frame++) {
    // Sample distinct frames to catch intermittent face corruption.
    expect(await titleInk(canvas)).toBeGreaterThan(30);
  }
  await clickCard();
  await expect.poll(() => titleInk(canvas)).toBeLessThan(20);
  await expect
    .poll(
      async () => Math.abs((await renderedCard(canvas)).width - front.width),
      { timeout: 15_000 }
    )
    .toBeLessThan(1);

  await page.getByRole("button", { name: "Update badge" }).click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-badge-text",
    UPDATED_TEXT
  );
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(page.locator("html")).toHaveClass("dark");
  await expect(page.locator("body")).toHaveAttribute(
    "data-badge-ink",
    "#888888"
  );
  // Worker texture updates can precede the next composited canvas frame.
  const darkFront = testInfo.outputPath("lanyard-dark-front.png");
  await expect
    .poll(async () => (await renderedCard(canvas, darkFront)).pill, {
      timeout: 15_000,
    })
    .toEqual([20, 20, 20]);
  await clickCard();
  await expect
    .poll(() => titleInk(canvas), { timeout: 15_000 })
    .toBeGreaterThan(30);
  await canvas.screenshot({
    path: testInfo.outputPath("lanyard-dark-back.png"),
    omitBackground: true,
  });
  await clickCard();
  await expect
    .poll(() => titleInk(canvas), { timeout: 15_000 })
    .toBeLessThan(20);
  await page.getByRole("button", { name: "Toggle portrait" }).click();
  await expect
    .poll(async () => (await renderedCard(canvas)).avatar, { timeout: 15_000 })
    .toEqual([255, 0, 0]);
  await page.getByRole("button", { name: "Toggle portrait" }).click();
  await expect
    .poll(async () => (await renderedCard(canvas)).avatar)
    .not.toEqual([255, 0, 0]);
  await page.getByRole("button", { name: "Toggle badge" }).click();
  await expect(canvas).toHaveCount(0);
  await page.getByRole("button", { name: "Toggle badge" }).click();
  await expect(canvas).toBeVisible();
  await expect(badge).toHaveAttribute("data-state", "live", {
    timeout: 15_000,
  });
  if (isMobile) {
    const cdp = await page.context().newCDPSession(page);
    // Chromium's synthetic pinch can send touch events without zooming the
    // viewport in headless mode. Move two contacts across the card instead.
    await cdp.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 2,
    });
    const pinch = async (from: number, to: number) => {
      const contacts = (radius: number) => [
        { x: center.x - radius, y: center.y, id: 0 },
        { x: center.x + radius, y: center.y, id: 1 },
      ];
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: contacts(from),
      });
      for (let step = 1; step <= 8; step++) {
        // Touch samples must arrive in order.
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: contacts(from + ((to - from) * step) / 8),
        });
        await page.evaluate(
          () =>
            new Promise<number>((resolve) => {
              requestAnimationFrame(resolve);
            })
        );
      }
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
    };
    const initialScale = await page.evaluate(
      () => window.visualViewport?.scale ?? 1
    );
    await pinch(50, 120);
    await expect
      .poll(() => page.evaluate(() => window.visualViewport?.scale ?? 1))
      .toBeGreaterThan(initialScale * 1.2);
    await pinch(120, 30);
    await expect
      .poll(() => page.evaluate(() => window.visualViewport?.scale ?? 1))
      .toBeCloseTo(initialScale, 1);
    await cdp.detach();
    expect(await titleInk(canvas)).toBeLessThan(20);
    await clickCard();
    await expect.poll(() => titleInk(canvas)).toBeGreaterThan(30);
  }
  expect(
    requests.filter(
      (url) =>
        !(
          url === "https://lanyard.test/" ||
          url.startsWith("data:") ||
          url.startsWith("blob:")
        )
    )
  ).toEqual([]);
  expect(errors).toEqual([]);
});

// Tracing records snapshots during the throttled frame measurement. Keep the
// startup report below and leave tracing enabled for the functional tests.
const performanceTest = test.extend({ trace: "off" });

performanceTest(
  "worker initialization keeps the page responsive under mobile CPU throttling",
  async ({ page, isMobile }, testInfo) => {
    performanceTest.skip(!isMobile, "Measure the constrained mobile path");
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
    await mountFixture(page, true, {
      initialPortrait: "portrait",
      captureText: false,
    });
    await expect(page.locator("body")).toHaveAttribute(
      "data-worker-started",
      "true"
    );
    await page.locator("#startup-action").click();
    await expect(page.locator("#startup-action")).toHaveText("Clicked");
    await expect(page.locator("body")).toHaveAttribute(
      "data-worker-ready",
      "true",
      { timeout: 20_000 }
    );
    const measurements = await page.locator("body").evaluate((element) => ({
      maximumMainThreadGap: Number(element.dataset.startupMaxGap),
      initializationMilliseconds: Number(element.dataset.startupElapsed),
      longTasks: JSON.parse(element.dataset.longTasks ?? "[]").filter(
        (task: { start: number; duration: number }) =>
          task.start + task.duration >= Number(element.dataset.workerBegan)
      ),
      workerBegan: Number(element.dataset.workerBegan),
      workerConstructed: Number(element.dataset.workerConstructed),
      gapStart: Number(element.dataset.gapStart),
      gapEnd: Number(element.dataset.gapEnd),
    }));
    const performanceResult = {
      ...measurements,
      cpuThrottle: 6,
      heartbeat: "requestAnimationFrame",
      graphicsRenderer: await page
        .locator("body")
        .evaluate(
          (element) =>
            JSON.parse(element.dataset.rendererStats ?? "{}").graphicsRenderer
        ),
      clientBundleBytes: clientBundle.length,
      workerBundleBytes: workerBundle.length,
    };
    const report = testInfo.outputPath("startup-performance.json");
    await writeFile(report, JSON.stringify(performanceResult, null, 2));
    await testInfo.attach("startup-performance", {
      path: report,
      contentType: "application/json",
    });
    expect(measurements.maximumMainThreadGap).toBeLessThan(150);
    await cdp.detach();
  }
);

test("worker failure keeps a sharp static preview without starting main-thread WebGL", async ({
  page,
  isMobile,
}) => {
  await mountFixture(page, isMobile, { failWorker: true });
  await expect(page.locator("lanyard-badge")).toHaveAttribute(
    "data-state",
    "static"
  );
  await expect(page.locator("lanyard-badge canvas")).toHaveCount(0);
  const preview = page.locator("[data-preview]");
  await expect(preview).toBeVisible();
  const name = preview.getByText("Alex", { exact: true });
  await expect(name).toHaveCSS("color", "rgb(17, 17, 17)");
  await expect(page.locator("body")).not.toHaveAttribute("data-worker-ready");
  await expect(page.locator("body")).not.toHaveAttribute("data-badge-text");
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(name).toHaveCSS("color", "rgb(244, 240, 234)");
  await page.locator("#startup-action").click();
  await expect(page.locator("#startup-action")).toHaveText("Clicked");
});

for (const deviceScaleFactor of [1, 2]) {
  test.describe(`preview at ${deviceScaleFactor}×`, () => {
    test.use({ deviceScaleFactor });
    test("the static badge matches the first rendered frame", async ({
      page,
      isMobile,
    }) => {
      await mountFixture(page, isMobile, {
        holdFrame: true,
        initialPortrait: "vector",
        reducedMotion: deviceScaleFactor === 1,
      });
      const wrapper = page.locator("lanyard-badge");
      await expect(page.locator("body")).toHaveAttribute(
        "data-frame-held",
        "true"
      );
      const preview = wrapper.locator("[data-preview]");
      const canvas = wrapper.locator("canvas");
      const name = preview.getByText("Alexandra Tanaka", { exact: true });
      await expect(name).toHaveCSS("height", "152px");
      await expect(preview).toContainText("@alex-example · デザイン 中文");
      await expect(page.locator("body")).toHaveAttribute(
        "data-badge-text",
        /"Alexandra","Tanaka","@alex-example · デザイン","中文"/
      );
      const before = await renderedCard(preview);
      await page.evaluate(() => {
        document
          .querySelector<HTMLElement>("[data-preview]")
          ?.style.setProperty("visibility", "hidden");
        document.querySelector("canvas")?.style.setProperty("opacity", "1");
      });
      const live = await renderedCard(canvas);
      expect(before.avatar).toEqual([255, 0, 0]);
      expect(live.avatar).toEqual(before.avatar);
      expect(live.nameSharpness).toBeGreaterThan(before.nameSharpness * 0.7);
      expect(live.weaveContrast).toBeGreaterThan(before.weaveContrast * 0.5);
      for (const key of ["top", "left", "width", "height"] as const) {
        expect(Math.abs(before[key] - live[key])).toBeLessThanOrEqual(1);
      }
      await page.evaluate(() =>
        document.dispatchEvent(new Event("release-frame"))
      );
      await expect(wrapper).toHaveAttribute("data-state", "live");
      await expect(page.locator("body")).toHaveAttribute(
        "data-release-count",
        "1"
      );
    });
  });
}

test("the preview covers loading and physics waits for the completed handoff", async ({
  page,
  isMobile,
}, testInfo) => {
  const imageRequests: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "image") {
      imageRequests.push(request.url());
    }
  });
  await mountFixture(page, isMobile, {
    reducedMotion: false,
    startupDelay: 900,
  });
  const wrapper = page.locator("lanyard-badge");
  const canvas = wrapper.locator("canvas");
  const preview = page.locator("[data-preview]");
  await expect(preview.getByText("Alex", { exact: true })).toBeVisible();
  await expect(canvas).toHaveCSS("opacity", "0");
  await expect(wrapper).toHaveAttribute("data-state", "loading");
  await wrapper.screenshot({
    path: testInfo.outputPath("loading-preview.png"),
    omitBackground: true,
  });
  await expect(wrapper).toHaveAttribute("data-state", "live", {
    timeout: 15_000,
  });
  await expect(page.locator("[data-preview]")).not.toBeVisible();
  expect(imageRequests).toEqual([]);
  await expect(page.locator("body")).toHaveAttribute("data-release-count", "1");
  const timing = await page.locator("body").evaluate((body) => ({
    heldY: JSON.parse(body.dataset.rendererStats ?? "{}").bodyY,
    releaseY: Number(body.dataset.releaseY),
    elapsed: Number(body.dataset.releasedAt) - Number(body.dataset.readyAt),
  }));
  expect(timing.releaseY).toBeCloseTo(timing.heldY, 8);
  expect(timing.elapsed).toBeGreaterThanOrEqual(140);
  await expect
    .poll(
      () =>
        page
          .locator("body")
          .evaluate((body) => Number(body.dataset.poseY ?? "Infinity")),
      { timeout: 15_000 }
    )
    .toBeLessThan(timing.heldY - 0.05);
  await canvas.screenshot({
    path: testInfo.outputPath("settled-after-handoff.png"),
    omitBackground: true,
  });
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-badge-ink",
    "#888888"
  );
  await expect(page.locator("body")).toHaveAttribute("data-release-count", "1");
});

test("reduced motion, theme changes, and resizing during loading use the latest complete frame", async ({
  page,
  isMobile,
}, testInfo) => {
  await mountFixture(page, isMobile, { startupDelay: 600 });
  await expect(
    page.locator("[data-preview]").getByText("Alex", { exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Dark theme" }).click();
  const width = isMobile ? 260 : 380;
  await page.locator(".lanyard-host").evaluate((host, size) => {
    (host as HTMLElement).style.width = `${size}px`;
  }, width);
  const wrapper = page.locator("lanyard-badge");
  await expect(wrapper).toHaveAttribute("data-state", "live", {
    timeout: 15_000,
  });
  const canvas = wrapper.locator("canvas");
  const pixels = await canvas.evaluate((element) => ({
    width: (element as HTMLCanvasElement).width,
    expected: Math.round(
      element.getBoundingClientRect().width * Math.min(devicePixelRatio, 2)
    ),
  }));
  expect(pixels.width).toBe(pixels.expected);
  const resized = testInfo.outputPath("lanyard-resized.png");
  await expect
    .poll(async () => (await renderedCard(canvas, resized)).pill)
    .toEqual([20, 20, 20]);
  await expect(page.locator("body")).toHaveAttribute("data-release-count", "1");
  const before = await renderedCard(canvas);
  // A reduced-motion frame must keep its pose through a real interaction.
  await page.locator("#startup-action").click();
  await expect(page.locator("#startup-action")).toHaveText("Clicked");
  const after = await renderedCard(canvas);
  expect(after.top).toBe(before.top);
  expect(after.left).toBe(before.left);
  await expect(page.locator("body")).not.toHaveAttribute("data-pose-y");
});

test("a hidden page keeps the prepared badge held until it becomes visible", async ({
  page,
  isMobile,
}) => {
  await mountFixture(page, isMobile, {
    reducedMotion: false,
    startupDelay: 500,
  });
  await expect(page.locator("body")).toHaveAttribute(
    "data-worker-started",
    "true"
  );
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const wrapper = page.locator("lanyard-badge");
  await expect(page.locator("body")).toHaveAttribute(
    "data-worker-ready",
    "true",
    { timeout: 15_000 }
  );
  await expect(wrapper).toHaveAttribute("data-state", "loading");
  await expect(page.locator("body")).not.toHaveAttribute("data-release-count");
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(wrapper).toHaveAttribute("data-state", "live");
  await expect(page.locator("body")).toHaveAttribute("data-release-count", "1");
  const pose = await page.locator("body").evaluate((body) => ({
    ready: JSON.parse(body.dataset.rendererStats ?? "{}").bodyY,
    released: Number(body.dataset.releaseY),
  }));
  expect(pose.released).toBeCloseTo(pose.ready, 8);
});

test("the first live frame waits for the portrait and paints each face once", async ({
  page,
  isMobile,
}) => {
  const gate = Promise.withResolvers<void>();
  const portraits: string[] = [];
  page.context().on("request", (request) => {
    if (request.url().endsWith("/portrait.png")) {
      portraits.push(request.url());
    }
  });
  await mountFixture(page, isMobile, {
    initialPortrait: "portrait",
    portraitGate: gate.promise,
  });
  const body = page.locator("body");
  await expect(body).toHaveAttribute("data-worker-started", "true");
  await expect(page.locator("lanyard-badge")).toHaveAttribute(
    "data-state",
    "loading"
  );
  await expect(body).not.toHaveAttribute("data-worker-ready");
  gate.resolve();
  await expect(page.locator("lanyard-badge")).toHaveAttribute(
    "data-state",
    "live",
    { timeout: 15_000 }
  );
  expect(portraits).toHaveLength(1);
  const text: string[] = JSON.parse(
    (await body.getAttribute("data-badge-text")) ?? "[]"
  );
  expect(
    text.filter((line) => line === "Alex" || line === "Access Profile")
  ).toEqual(["Alex", "Access Profile"]);
  // The first live frame must include the portrait, without waiting for a repaint.
  expect(
    (await renderedCard(page.locator("lanyard-badge canvas"))).avatar
  ).toEqual([255, 0, 0]);
});

test("losing WebGL restores the rendered profile and portrait", async ({
  page,
  isMobile,
}) => {
  await mountFixture(page, isMobile, { initialPortrait: "portrait" });
  const badge = page.locator("lanyard-badge");
  await expect(badge).toHaveAttribute("data-state", "live", {
    timeout: 15_000,
  });
  await page
    .workers()[0]
    .evaluate(() => self.dispatchEvent(new Event("lose-graphics")));
  await expect(badge).toHaveAttribute("data-state", "static");
  await expect(badge.locator("canvas")).toHaveCount(0);
  await expect(badge.getByText("Alex", { exact: true })).toBeVisible();
  await expect(badge.locator("img")).toBeVisible();
});

test("a failed portrait keeps the static preview", async ({
  page,
  isMobile,
}) => {
  const portrait = "https://lanyard.test/portrait.png";
  const failed = page
    .context()
    .waitForEvent("response", (response) => response.url() === portrait);
  await mountFixture(page, isMobile, {
    initialPortrait: "portrait",
    portraitError: true,
  });
  expect((await failed).status()).toBe(500);
  await expect(page.locator("lanyard-badge")).toHaveAttribute(
    "data-state",
    "static"
  );
  await expect(page.locator("lanyard-badge canvas")).toHaveCount(0);
  await expect(
    page.locator("[data-preview]").getByText("Alex", { exact: true })
  ).toBeVisible();
});

test("a stalled worker times out to a usable static badge", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "The same deadline is used on desktop and mobile");
  await mountFixture(page, false, { startupDelay: 15_000 });
  await page.locator("#startup-action").click();
  await expect(page.locator("#startup-action")).toHaveText("Clicked");
  await expect(page.locator("lanyard-badge")).toHaveAttribute(
    "data-state",
    "static",
    { timeout: 12_000 }
  );
  await expect(page.locator("lanyard-badge canvas")).toHaveCount(0);
  await expect(
    page.locator("[data-preview]").getByText("Alex", { exact: true })
  ).toBeVisible();
});

test("hiding a badge retains the live canvas and removal releases its worker", async ({
  page,
  isMobile,
}) => {
  await mountFixture(page, isMobile, {
    startupDelay: 800,
    offscreen: true,
  });
  const wrapper = page.locator("lanyard-badge");
  await expect(wrapper).not.toBeInViewport();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestIdleCallback(() => resolve());
      })
  );
  await expect(page.locator("body")).not.toHaveAttribute("data-worker-started");
  await wrapper.scrollIntoViewIfNeeded();
  await expect(wrapper).toHaveAttribute("data-state", "live", {
    timeout: 15_000,
  });
  await wrapper.locator("canvas").evaluate((node) => {
    (node as HTMLElement).dataset.activityMarker = "retained";
  });
  await page.getByRole("button", { name: "Hide or restore badge" }).click();
  await expect(wrapper).not.toBeVisible();
  await expect(wrapper.locator("canvas")).toHaveCount(1);
  await expect(page.locator("body")).toHaveAttribute("data-worker-count", "1");
  await page.getByRole("button", { name: "Hide or restore badge" }).click();
  await expect(wrapper).toHaveAttribute("data-state", "live");
  await expect(wrapper.locator("canvas")).toHaveAttribute(
    "data-activity-marker",
    "retained"
  );
  await expect(page.locator("[data-preview]")).not.toBeVisible();
  await expect(page.locator("body")).toHaveAttribute("data-worker-count", "1");
  await page.getByRole("button", { name: "Hide or restore badge" }).click();
  await page.getByRole("button", { name: "Toggle badge", exact: true }).click();
  await expect(wrapper).toHaveCount(0);
  await expect(page.locator("body")).toHaveAttribute(
    "data-worker-terminated",
    "1"
  );
});

test("a stalled replacement preparation gets its own static-fallback deadline", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "The revision watchdog is shared across layouts");
  await mountFixture(page, false, { startupDelay: 300 });
  await expect(page.locator("body")).toHaveAttribute(
    "data-worker-started",
    "true"
  );
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const wrapper = page.locator("lanyard-badge");
  await expect(page.locator("body")).toHaveAttribute(
    "data-worker-ready",
    "true",
    { timeout: 15_000 }
  );
  const replacement = page.waitForRequest("https://lanyard.test/stalled.png");
  await page.getByRole("button", { name: "Stall portrait" }).click();
  await replacement;
  await expect(wrapper).toHaveAttribute("data-state", "static", {
    timeout: 12_000,
  });
  await expect(wrapper.locator("canvas")).toHaveCount(0);
});

test("a settled simulation sleeps despite frame jitter and wakes for a flip", async ({
  page,
  isMobile,
}) => {
  // Each frame advances the fixture by about 16 ms of simulated time.
  // Software WebGL renders these frames considerably slower than real time.
  test.setTimeout(140_000);
  await mountFixture(page, isMobile, {
    reducedMotion: false,
    frameJitter: true,
  });
  const wrapper = page.locator("lanyard-badge");
  await expect(wrapper).toHaveAttribute("data-state", "live", {
    timeout: 15_000,
  });
  await expect(page.locator("body")).toHaveAttribute("data-sleep-count", "1", {
    timeout: 55_000,
  });
  const box = await wrapper.boundingBox();
  if (!box) {
    throw new Error("Missing badge dimensions");
  }
  const point = { x: box.x + box.width / 2, y: box.y + box.height * 0.55 };
  if (isMobile) {
    await page.touchscreen.tap(point.x, point.y);
  } else {
    await page.mouse.click(point.x, point.y);
  }
  await expect
    .poll(() => titleInk(wrapper.locator("canvas")))
    .toBeGreaterThan(30);
  await expect(page.locator("body")).toHaveAttribute("data-sleep-count", "2", {
    timeout: 55_000,
  });
});
