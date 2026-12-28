import { bundleBrowser } from "../../apps/web/__tests__/bundle-browser";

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
    'canvas.addEventListener("webglcontextlost",',
    'globalThis.addEventListener("lose-graphics", () => renderer.getContext().getExtension("WEBGL_lose_context").loseContext());'
  );
  before(
    "await renderer.compileAsync",
    "await new Promise(resolve => setTimeout(resolve, globalThis.__fixtureStartupDelay || 0));"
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
    if (sim.calm > 0.1 && !globalThis.__fixturePoseCaptured) {
      globalThis.__fixturePoseCaptured = true;
      emit({type:"fixture-pose",y:sim.body.position.y});
    }
  `
  );
  return source;
}

export async function bundleLanyard() {
  const worker = await bundleBrowser(
    "src/components/home/lanyard/lanyard.worker.ts",
    [
      {
        name: "renderer-diagnostics",
        enforce: "pre",
        transform(source, id) {
          if (RENDERER_FILE.test(id)) {
            return instrumentRenderer(source);
          }
        },
      },
    ]
  );
  const client = await bundleBrowser(
    "__tests__/fixtures/lanyard-browser-client.ts",
    [
      {
        name: "fixture-renderer-url",
        enforce: "pre",
        transform(source, id) {
          if (LANYARD_FILE.test(id)) {
            return replaceOnce(
              source,
              'new URL("./lanyard.worker.ts", import.meta.url)',
              "globalThis.__lanyardWorkerUrl"
            );
          }
        },
      },
    ]
  );
  return {
    clientStyles: client.css,
    workerBundle: worker.script,
    clientBundle: client.script,
  };
}
