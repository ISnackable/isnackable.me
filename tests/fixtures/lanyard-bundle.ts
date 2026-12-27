import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build, type Options } from "tsup";

const browserDependencies = /.*/;
const LANYARD_FILE = /\/lanyard\/controller\.ts$/;
const RENDERER_FILE = /\/lanyard\/renderer\.ts$/;

/** Hooks run only inside the fixture bundle. A changed hook must fail the build, before a browser timeout. */
function replaceOnce(source: string, marker: string, replacement: string) {
  const index = source.indexOf(marker);
  if (index === -1 || index !== source.lastIndexOf(marker)) {
    throw new Error(`Expected one lanyard fixture hook at ${marker}`);
  }
  return source.replace(marker, () => replacement);
}

function instrumentRenderer(original: string) {
  let source = original;
  function before(marker: string, code: string) {
    source = replaceOnce(source, marker, `${code}\n${marker}`);
  }

  before(
    "await renderer.compileAsync",
    "await new Promise(resolve => setTimeout(resolve, globalThis.__fixtureStartupDelay || 0));"
  );
  before(
    "const response = await fetch",
    'if (url.endsWith("/stalled.png")) await new Promise(() => {});'
  );
  before(
    'emit({ type: "ready", revision });',
    `
    const context = renderer.getContext();
    const debug = context.getExtension("WEBGL_debug_renderer_info");
    emit({type:"fixture-metrics", data:{
      bodyY: sim.body.position.y,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      faceWidth: frontCanvas.width,
      faceHeight: frontCanvas.height,
      pixelRatio: renderer.getPixelRatio(),
      antialias: context.getContextAttributes()?.antialias,
      graphicsRenderer: context.getParameter(debug?.UNMASKED_RENDERER_WEBGL || context.RENDERER),
    }});
  `
  );
  before(
    "released = true;",
    'emit({type:"fixture-release",y:sim.body.position.y});'
  );
  // Vary the frame timestamp. Leave the renderer's actual delta and fixed step calculations intact.
  before(
    "const elapsedSeconds =",
    `
    if (globalThis.__fixtureFrameJitter) {
      const durations = [16.3, 17.2, 15.5, 18, 16.8];
      now = lastFrameTime + durations[globalThis.__fixtureJitterIndex++ % durations.length];
    }
  `
  );
  before(
    "if (visible && !resting)",
    `
    if (resting) emit({type:"fixture-sleep"});
    if (simulationTime > 1.5 && !globalThis.__fixturePoseCaptured) {
      globalThis.__fixturePoseCaptured = true;
      emit({type:"fixture-pose",y:sim.body.position.y});
    }
  `
  );
  return source;
}

export async function bundleLanyard() {
  const fixtureDirectory = await mkdtemp(
    path.join(tmpdir(), "lanyard-browser-")
  );
  try {
    const options: Options = {
      config: false,
      outDir: fixtureDirectory,
      outExtension: () => ({ js: ".js" }),
      format: ["iife"],
      platform: "browser",
      target: "es2022",
      tsconfig: "apps/web/tsconfig.json",
      noExternal: [browserDependencies],
      esbuildOptions(esbuild) {
        esbuild.jsx = "automatic";
        esbuild.define = {
          "process.env": "{}",
          "process.env.NODE_ENV": '"production"',
        };
      },
      esbuildPlugins: [
        {
          name: "renderer-diagnostics",
          setup(bundler) {
            bundler.onLoad(
              { filter: RENDERER_FILE },
              async ({ path: file }) => ({
                contents: instrumentRenderer(await readFile(file, "utf8")),
                loader: "ts",
              })
            );
          },
        },
      ],
      minify: true,
      silent: true,
    };
    await build({
      ...options,
      entry: {
        worker: path.resolve(
          "apps/web/src/components/home/lanyard/lanyard.worker.ts"
        ),
      },
    });
    await build({
      ...options,
      loader: { ".css": "local-css" },
      entry: {
        lanyard: path.resolve(
          "apps/web/__tests__/fixtures/lanyard-browser-client.ts"
        ),
      },
      esbuildPlugins: [
        {
          name: "fixture-renderer-urls",
          setup(bundler) {
            bundler.onLoad(
              { filter: LANYARD_FILE },
              async ({ path: file }) => ({
                contents: replaceOnce(
                  await readFile(file, "utf8"),
                  'new URL("./lanyard.worker.ts", import.meta.url)',
                  "globalThis.__lanyardWorkerUrl"
                ),
                loader: "ts",
              })
            );
          },
        },
      ],
    });
    return {
      clientStyles: await readFile(
        path.join(fixtureDirectory, "lanyard.css"),
        "utf8"
      ),
      workerBundle: await readFile(
        path.join(fixtureDirectory, "worker.js"),
        "utf8"
      ),
      clientBundle: await readFile(
        path.join(fixtureDirectory, "lanyard.js"),
        "utf8"
      ),
    };
  } finally {
    await rm(fixtureDirectory, { recursive: true, force: true });
  }
}
