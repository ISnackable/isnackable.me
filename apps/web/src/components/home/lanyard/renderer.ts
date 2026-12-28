import { MathUtils, Vector3 } from "three";
import { paintBadgeFace } from "./content";
import { cardLayout as layout, VIEW_HEIGHT } from "./layout";
import { createBadgePointer } from "./pointer";
import type { LanyardCommand, LanyardEvent } from "./protocol";
import { createBadgeScene } from "./scene";
import {
  createSimulation,
  flipSimulation,
  PHYSICS_STEP,
  placeHanging,
  placeReduced,
  placeStartup,
  stepSimulation,
} from "./simulation";

const MAX_FACE_SIZE = 2048;
const FACE_OVERSAMPLE = 1.75;
const FACE_STEP = 32;

/** Hold the first complete frame until the page releases the physics loop. */
export function createLanyardRenderer(
  initial: Extract<LanyardCommand, { type: "init" }>,
  emit: (event: LanyardEvent) => void
) {
  const { canvas } = initial;
  let { configuration: settings, size, revision } = initial;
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
  } = badgeScene;
  let avatar: ImageBitmap | null = null;
  let released = false;
  let frameId = 0;
  let lastFrameTime = 0;
  let accumulatedTime = 0;
  let visible = true;
  const restPosition = new Vector3();

  const paintFaces = () => {
    // Match the displayed height closely. Large power-of-two jumps blur fine
    // strokes when mipmapped. Small steps still absorb fractional resizes.
    const pixelHeight =
      (size.height * layout.height * size.pixelRatio) / VIEW_HEIGHT;
    const height = MathUtils.clamp(
      Math.ceil((pixelHeight * FACE_OVERSAMPLE) / FACE_STEP) * FACE_STEP,
      256,
      MAX_FACE_SIZE
    );
    const width = Math.round((height * layout.width) / layout.height);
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

  const tick = (now: number) => {
    frameId = 0;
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
      stepSimulation(sim, PHYSICS_STEP, pointer.dragTarget);
    }
    accumulatedTime = Math.max(0, accumulatedTime - steps * PHYSICS_STEP);
    const body = sim.body;
    if (
      !Number.isFinite(
        body.position.x + body.position.y + body.position.z + body.quaternion.w
      )
    ) {
      placeHanging(sim);
    }
    render();
    const resting = sim.calm > 1.2;
    if (visible && !resting) {
      frameId = requestAnimationFrame(tick);
    }
  };

  const start = () => {
    if (frameId || !visible || !released || settings.reducedMotion) {
      return;
    }
    sim.calm = 0;
    accumulatedTime = 0;
    lastFrameTime = performance.now();
    frameId = requestAnimationFrame(tick);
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

  const resize = () => {
    const ratio = size.pixelRatio;
    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();
    // Set the dimensions and density together: setPixelRatio() also resizes,
    // which otherwise allocates and clears the GPU buffer twice on startup.
    const width = Math.round(size.width * ratio);
    const height = Math.round(size.height * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      renderer.setDrawingBufferSize(width / ratio, height / ratio, ratio);
    }
  };

  // compileAsync only covers shaders. Keep the static preview until the GPU
  // finishes drawing the first real frame, even when reduced motion skips the fade.
  const waitForFirstFrame = async (current: number) => {
    const gl = renderer.getContext();
    if (!(gl instanceof WebGL2RenderingContext)) {
      throw new Error("WebGL 2 is unavailable");
    }
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) {
      throw new Error("Badge frame synchronization failed");
    }
    try {
      gl.flush();
      while (current === revision) {
        // Check one fence on successive frames without blocking the worker.
        await new Promise<number>((resolve) => {
          requestAnimationFrame(resolve);
        });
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

  const prepare = async (current: number) => {
    // The portrait message completes this revision. Avoid painting both faces
    // twice or clearing the previous frame while the new portrait decodes.
    if (settings.avatarUrl && !avatar) {
      return;
    }
    resize();
    setTheme(settings.isDark);
    paintFaces();
    if (released) {
      if (settings.reducedMotion) {
        renderReduced();
      } else {
        render();
        start();
      }
      return;
    }
    await renderer.compileAsync(scene, camera);
    if (current !== revision) {
      return;
    }
    placeStartup(sim, settings.reducedMotion, restPosition);
    render();
    await waitForFirstFrame(current);
    if (current === revision) {
      emit({ type: "ready", revision });
    }
  };
  const prepareFrame = () => {
    const current = revision;
    prepare(current).catch((error: unknown) => {
      if (current === revision) {
        emit({ type: "error", message: String(error) });
      }
    });
  };

  canvas.addEventListener("webglcontextlost", () => {
    emit({ type: "error", message: "The badge graphics context was lost" });
  });
  prepareFrame();

  return (command: Exclude<LanyardCommand, { type: "init" }>) => {
    switch (command.type) {
      case "configure":
        pointer.cancel();
        if (command.configuration.reducedMotion) {
          cancelAnimationFrame(frameId);
          frameId = 0;
        }
        if (command.configuration.avatarUrl !== settings.avatarUrl) {
          avatar?.close();
          avatar = null;
        }
        settings = command.configuration;
        size = command.size;
        revision = command.revision;
        prepareFrame();
        break;
      case "portrait":
        avatar?.close();
        avatar = command.image;
        prepareFrame();
        break;
      case "reveal":
        if (command.revision === revision && !released) {
          released = true;
          start();
        }
        break;
      case "cancel":
        pointer.cancel();
        break;
      case "flip":
        if (released && !pointer.pressed) {
          flip();
        }
        break;
      case "pointer":
        pointer.handle(command.pointer);
        break;
      case "visibility":
        visible = command.visible;
        if (visible) {
          start();
        } else {
          pointer.cancel();
          cancelAnimationFrame(frameId);
          frameId = 0;
        }
        break;
    }
  };
}
