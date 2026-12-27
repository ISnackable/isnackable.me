import { MathUtils, Vector3 } from "three";
import { type BadgePortrait, paintBadgeFace } from "./content";
import { BEVEL, cardLayout as layout, THICKNESS } from "./geometry";
import { createBadgePointer } from "./pointer";
import type {
  LanyardConfiguration,
  LanyardEvent,
  LanyardRenderer,
  LanyardSize,
} from "./protocol";
import { createBadgeScene } from "./scene";
import {
  configureSimulation,
  createPhysics,
  createSimulation,
  flipSimulation,
  PHYSICS_STEP,
  placeHanging,
  placeReduced,
  placeStartup,
  stepSimulation,
} from "./simulation";

const MAX_FACE_SIZE = 2048;
const FACE_OVERSAMPLE = 3;

const scheduleFrame = (callback: FrameRequestCallback) =>
  typeof requestAnimationFrame === "function"
    ? requestAnimationFrame(callback)
    : setTimeout(() => callback(performance.now()), 16);
type FrameId = ReturnType<typeof scheduleFrame>;
const cancelFrame = (id: FrameId) =>
  typeof id === "number" && typeof cancelAnimationFrame === "function"
    ? cancelAnimationFrame(id)
    : clearTimeout(id);
const closePortrait = (portrait: BadgePortrait | null) => {
  if (portrait && "close" in portrait) {
    portrait.close();
  }
};
const loadPortrait = async (
  url: string,
  signal: AbortSignal
): Promise<BadgePortrait | null> => {
  try {
    if (typeof document === "undefined") {
      const response = await fetch(url, { signal });
      if (!response.ok) {
        return null;
      }
      return await createImageBitmap(await response.blob());
    }
    return await new Promise<HTMLImageElement | null>((resolve) => {
      const image = new Image();
      const finish = (value: HTMLImageElement | null) => {
        image.onload = null;
        image.onerror = null;
        signal.removeEventListener("abort", abort);
        resolve(value);
      };
      const abort = () => finish(null);
      signal.addEventListener("abort", abort, { once: true });
      image.crossOrigin = "anonymous";
      image.decoding = "async";
      image.onload = () => finish(image);
      image.onerror = () => finish(null);
      image.src = url;
    });
  } catch {
    return null;
  }
};

const physics = createPhysics({
  gravity: 1,
  damping: 0.5,
  elasticity: 0.5,
  breeze: 0,
  reducedMotion: false,
});

/** Capture and the interactive worker use the same prepare → reveal lifecycle. */
export function createLanyardRenderer(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  configuration: LanyardConfiguration,
  initialSize: LanyardSize,
  emit: (event: LanyardEvent) => void,
  initialRevision = 0
): LanyardRenderer {
  const sim = createSimulation();
  const badgeScene = createBadgeScene(canvas, sim);

  const {
    renderer,
    scene,
    camera,
    frontCanvas,
    backCanvas,
    frontTexture,
    backTexture,
    setTheme,
    render,
    dispose,
  } = badgeScene;
  let settings = configuration;
  let applied: LanyardConfiguration | undefined;
  let framingKey = "";
  let avatar: BadgePortrait | null = null;
  let avatarRequest: AbortController | null = null;
  const view = { width: 1, height: 1 };
  let ready = false;
  let released = false;
  let revision = initialRevision;
  let preparation = 0;
  let avatarTask: Promise<boolean> = Promise.resolve(true);
  let frameId: FrameId = 0;
  let lastFrameTime = performance.now();
  let simulationTime = 0;
  let accumulatedTime = 0;
  let visible = true;
  let alive = true;
  const restPosition = new Vector3();

  const paintFaces = () => {
    // Allocate for the badge's actual physical pixels, with 3x headroom for
    // sharp text. A 2K cap applies to the longest side, not just its width.
    const viewHeight = 60 * Math.tan((settings.fov * Math.PI) / 360);
    const pixelHeight =
      (view.height * layout.height * renderer.getPixelRatio()) / viewHeight;
    const longestSide = Math.max(
      pixelHeight,
      (pixelHeight * layout.width) / layout.height
    );
    const resolution = MathUtils.clamp(
      2 ** Math.ceil(Math.log2(longestSide * FACE_OVERSAMPLE)),
      512,
      MAX_FACE_SIZE
    );
    const scale = resolution / Math.max(layout.width, layout.height);
    const width = Math.round(layout.width * scale);
    const height = Math.round(layout.height * scale);
    if (frontCanvas.width !== width || frontCanvas.height !== height) {
      frontCanvas.width = width;
      frontCanvas.height = height;
      backCanvas.width = width;
      backCanvas.height = height;
      frontTexture.dispose();
      backTexture.dispose();
    }
    paintBadgeFace(
      frontCanvas,
      "front",
      settings.dictionary,
      settings.isDark,
      avatar
    );
    paintBadgeFace(
      backCanvas,
      "back",
      settings.dictionary,
      settings.isDark,
      null
    );
    frontTexture.needsUpdate = true;
    backTexture.needsUpdate = true;
  };

  const loadAvatar = (url?: string) => {
    avatarRequest?.abort();
    closePortrait(avatar);
    avatar = null;
    if (!url) {
      avatarTask = Promise.resolve(true);
      return;
    }
    const request = new AbortController();
    avatarRequest = request;
    avatarTask = loadPortrait(url, request.signal).then((portrait) => {
      if (!alive || request.signal.aborted) {
        closePortrait(portrait);
        return false;
      }
      avatar = portrait;
      paintFaces();
      return Boolean(portrait);
    });
  };

  const frameView = () => {
    const aspect = view.width / view.height;
    // Retain the original hero camera, card dimensions, and responsive framing.
    const viewHeight = 60 * Math.tan((settings.fov * Math.PI) / 360);
    camera.fov = settings.fov;
    camera.aspect = aspect;
    camera.position.set(0, 0, 30);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const anchorY = viewHeight / 2 + 0.2;
    const top = view.width < 320 ? 0.047 : 0.36;
    const cardTop = viewHeight / 2 - viewHeight * top;
    const hangTop = cardTop + (layout.hangY - layout.height / 2);
    sim.anchor.set(0, anchorY, 0);
    configureSimulation(sim, layout, anchorY - hangTop, THICKNESS + BEVEL * 2);
    sim.nodes[0].copy(sim.anchor);
    sim.previous[0].copy(sim.anchor);
  };

  // Reframe on resize without restarting a simulation the user is dragging.
  function updateAppearance() {
    const nextFrame = [
      view.width,
      view.height,
      settings.fov,
      renderer.getPixelRatio(),
    ].join("|");
    const resized = nextFrame !== framingKey;
    if (resized) {
      frameView();
      if (!applied) {
        placeHanging(sim, layout, false);
      }
      framingKey = nextFrame;
    }
    const avatarChanged = settings.avatarUrl !== applied?.avatarUrl;
    const themeChanged = settings.isDark !== applied?.isDark;
    if (avatarChanged) {
      loadAvatar(settings.avatarUrl);
    }
    if (themeChanged) {
      setTheme(settings.isDark);
    }
    if (
      resized ||
      avatarChanged ||
      themeChanged ||
      settings.dictionary !== applied?.dictionary
    ) {
      paintFaces();
    }
    applied = settings;
  }
  const tick = (now: number) => {
    frameId = 0;
    if (!alive) {
      return;
    }
    const elapsedSeconds = Math.min(
      1 / 30,
      Math.max(0, (now - lastFrameTime) / 1000)
    );
    lastFrameTime = now;
    accumulatedTime += elapsedSeconds;
    // Fixed physics steps keep numerical resting energy independent of frame
    // jitter, so a settled badge can actually sleep on variable-refresh phones.
    const steps = Math.floor((accumulatedTime + 1e-9) / PHYSICS_STEP);
    for (let step = 0; step < steps; step++) {
      simulationTime += PHYSICS_STEP;
      stepSimulation(
        sim,
        PHYSICS_STEP,
        physics,
        simulationTime,
        pointer.dragTarget
      );
    }
    accumulatedTime = Math.max(0, accumulatedTime - steps * PHYSICS_STEP);
    const body = sim.body;
    if (
      !Number.isFinite(
        body.position.x + body.position.y + body.position.z + body.quaternion.w
      )
    ) {
      placeHanging(sim, layout, false);
    }
    render();
    const resting = sim.calm > 1.2 && physics.breeze === 0;
    if (visible && !resting) {
      frameId = scheduleFrame(tick);
    }
  };

  const start = () => {
    if (
      frameId ||
      !visible ||
      !alive ||
      !ready ||
      !released ||
      settings.reducedMotion
    ) {
      return;
    }
    sim.calm = 0;
    accumulatedTime = 0;
    lastFrameTime = performance.now();
    frameId = scheduleFrame(tick);
  };

  const pointer = createBadgePointer(badgeScene, sim.body.position, {
    onCursor: (value) => emit({ type: "cursor", value }),
    onDragChange: updatePose,
    onTap: flip,
  });

  function renderReduced() {
    placeReduced(sim, pointer.dragTarget ?? restPosition);
    render();
  }

  function updatePose() {
    if (settings.reducedMotion) {
      renderReduced();
    } else {
      start();
    }
  }

  function flip(point: Vector3 = sim.body.position) {
    flipSimulation(sim, point, camera.position, settings.reducedMotion);
    emit({ type: "side", back: sim.turn !== 0 });
    updatePose();
  }

  const resize = (size: LanyardSize) => {
    if (!alive) {
      return;
    }
    view.width = Math.max(1, size.width);
    view.height = Math.max(1, size.height);
    const ratio = Math.min(size.pixelRatio, 2);
    // Set the dimensions and density together: setPixelRatio() also resizes,
    // which otherwise allocates and clears the GPU buffer twice on startup.
    if (
      canvas.width !== Math.floor(view.width * ratio) ||
      canvas.height !== Math.floor(view.height * ratio)
    ) {
      renderer.setDrawingBufferSize(view.width, view.height, ratio);
    }
    updateAppearance();
    if (ready) {
      render();
    }
  };

  // compileAsync only covers shaders. Keep the static preview until the GPU
  // finishes drawing the first real frame, even when reduced motion skips the fade.
  const waitForFirstFrame = async (isCurrent: () => boolean) => {
    const gl = renderer.getContext();
    if (!(gl instanceof WebGL2RenderingContext)) {
      return;
    }
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) {
      throw new Error("Badge frame synchronization failed");
    }
    try {
      gl.flush();
      while (isCurrent()) {
        // biome-ignore lint/performance/noAwaitInLoops: Check one fence on successive frames without blocking the worker.
        await new Promise<number>(scheduleFrame);
        const status = gl.clientWaitSync(fence, 0, 0);
        if (status === gl.WAIT_FAILED) {
          throw new Error("Badge frame unavailable");
        }
        if (status !== gl.TIMEOUT_EXPIRED) {
          return;
        }
      }
    } finally {
      gl.deleteSync(fence);
    }
  };

  const prepare = async () => {
    const current = ++preparation;
    const isCurrent = () => alive && current === preparation;
    const portraitLoaded = await avatarTask;
    if (!isCurrent()) {
      return;
    }
    if (!portraitLoaded) {
      throw new Error("The badge portrait could not be loaded");
    }
    // Never reveal a half-painted badge, including when a theme/configuration
    // update arrives during asynchronous material compilation.
    await renderer.compileAsync(scene, camera);
    if (!isCurrent()) {
      return;
    }
    if (!released || settings.reducedMotion) {
      const turn = sim.turn;
      placeStartup(sim, layout, physics, settings.reducedMotion, restPosition);
      sim.turn = turn;
    }
    ready = true;
    if (released && settings.reducedMotion) {
      renderReduced();
    } else {
      render();
    }
    if (!released) {
      await waitForFirstFrame(isCurrent);
      if (!isCurrent()) {
        return;
      }
    }
    emit({ type: "ready", revision });
    if (released && !settings.reducedMotion) {
      start();
    }
  };
  const prepareFrame = () => {
    const pending = prepare();
    const current = preparation;
    pending.catch((error: unknown) => {
      if (alive && current === preparation) {
        emit({ type: "error", message: String(error) });
      }
    });
  };
  canvas.addEventListener("webglcontextlost", () => {
    if (alive) {
      emit({ type: "error", message: "The badge graphics context was lost" });
    }
  });
  resize(initialSize);
  prepareFrame();

  return {
    configure(next, size, nextRevision) {
      pointer.cancel();
      if (next.reducedMotion) {
        cancelFrame(frameId);
        frameId = 0;
      }
      revision = nextRevision;
      settings = next;
      resize(size);
      prepareFrame();
    },
    reveal(nextRevision) {
      if (!ready || revision !== nextRevision || released) {
        return;
      }
      released = true;
      if (!settings.reducedMotion) {
        start();
      }
    },
    resize,
    cancel: pointer.cancel,
    flip() {
      if (ready && released && !pointer.pressed) {
        flip();
      }
    },
    pointer(event) {
      pointer.handle(event);
    },
    setVisible(next) {
      visible = next;
      if (visible) {
        start();
      } else {
        pointer.cancel();
        cancelFrame(frameId);
        frameId = 0;
      }
    },
    dispose() {
      alive = false;
      avatarRequest?.abort();
      closePortrait(avatar);
      cancelFrame(frameId);
      dispose();
    },
  };
}
