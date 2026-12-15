import styles from "./lanyard.module.css";
import type {
  LanyardCommand,
  LanyardConfiguration,
  LanyardEvent,
  LanyardPointer,
  LanyardSize,
} from "./lanyard-renderer";

function mountBadge(container: HTMLElement) {
  if (!container.dataset.config) {
    return;
  }
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const readConfiguration = (): LanyardConfiguration => ({
    ...JSON.parse(container.dataset.config ?? "{}"),
    reducedMotion: motion.matches,
    isDark: document.documentElement.classList.contains("dark"),
  });
  let configuration = readConfiguration();
  const control = document.createElement("button");
  control.className = styles.control;
  control.type = "button";
  control.disabled = true;
  const describe = (showBack: boolean) => {
    const profile = configuration.dictionary;
    const face = profile.badgeProfile;
    const reverse = profile.cardBackProfile;
    control.ariaLabel = face.name;
    control.ariaPressed = String(showBack);
    control.ariaDescription = (
      showBack
        ? [reverse.title, reverse.subtitle, reverse.description, reverse.footer]
        : [face.status, face.pass, face.handle, face.summary, ...face.details]
    )
      .filter(Boolean)
      .join(" · ");
  };
  describe(false);
  const overlay = container.querySelector<HTMLElement>("[data-preview]");
  const canvas = document.createElement("canvas");
  canvas.className = styles.canvas;
  canvas.setAttribute("aria-hidden", "true");
  control.append(canvas);
  container.append(control);
  container.dataset.state = "loading";
  overlay?.style.removeProperty("display");
  overlay?.style.removeProperty("opacity");
  let alive = true;
  let interactive = false;
  let visible = false;
  let failed = false;
  let worker: Worker | null = null;
  let revision = 0;
  let readyRevision = -1;
  let handoffRevision = -1;
  let frame = 0;
  let startupFrame = 0;
  let startupIdle: number | undefined;
  let captured: number | undefined;
  let animation: Animation | null = null;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  let lastConfiguration = "";

  const size = (): LanyardSize => {
    // The mobile hero scales its 250x360 wrapper by 1.38. Keep these
    // transformed bounds for the camera and for crisp physical pixels.
    const bounds = container.getBoundingClientRect();
    return {
      width: Math.max(1, bounds.width),
      height: Math.max(1, bounds.height),
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    };
  };
  const cancelHandoff = () => {
    cancelAnimationFrame(frame);
    animation?.cancel();
    animation = null;
    handoffRevision = -1;
    if (!interactive) {
      canvas.style.opacity = "0";
      if (overlay) {
        overlay.style.opacity = "1";
      }
    }
  };
  const releasePointer = () => {
    if (captured !== undefined && control.hasPointerCapture(captured)) {
      control.releasePointerCapture(captured);
    }
    captured = undefined;
  };
  const keepStatic = () => {
    if (!alive || failed) {
      return;
    }
    failed = true;
    interactive = false;
    cancelHandoff();
    clearTimeout(deadline);
    worker?.terminate();
    worker = null;
    releasePointer();
    control.disabled = true;
    describe(false);
    canvas.remove();
    container.dataset.state = "static";
    if (overlay) {
      overlay.style.opacity = "1";
      overlay.style.display = "";
    }
  };
  const armDeadline = (pendingRevision: number) => {
    clearTimeout(deadline);
    deadline = setTimeout(() => {
      if (
        !interactive &&
        revision === pendingRevision &&
        readyRevision !== pendingRevision
      ) {
        keepStatic();
      }
    }, 10_000);
  };
  const send = (command: LanyardCommand) => {
    try {
      worker?.postMessage(command);
    } catch {
      keepStatic();
    }
  };
  const handoff = () => {
    if (
      !alive ||
      failed ||
      interactive ||
      !visible ||
      document.hidden ||
      readyRevision !== revision ||
      handoffRevision === revision
    ) {
      return;
    }
    handoffRevision = revision;
    const current = revision;
    const finish = () => {
      if (
        !alive ||
        failed ||
        current !== revision ||
        !visible ||
        document.hidden
      ) {
        return;
      }
      animation?.cancel();
      animation = null;
      send({ type: "reveal", revision });
      if (failed) {
        return;
      }
      interactive = true;
      control.disabled = false;
      canvas.dataset.ready = "true";
      container.dataset.state = "live";
    };
    // A worker message can precede OffscreenCanvas compositing. Leave the
    // snapshot in place for two browser frames before exposing the canvas.
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (!alive || failed || current !== revision) {
          return;
        }
        canvas.style.opacity = "1";
        const target = overlay ?? canvas;
        animation = target.animate(
          { opacity: overlay ? [1, 0] : [0, 1] },
          {
            duration: motion.matches ? 0 : 150,
            easing: "cubic-bezier(0.23, 1, 0.32, 1)",
            fill: "forwards",
          }
        );
        animation.onfinish = finish;
      });
    });
  };
  const configure = () => {
    if (!alive || failed || !worker || !visible) {
      return;
    }
    const measured = size();
    const key = JSON.stringify([configuration, measured]);
    if (key === lastConfiguration) {
      return;
    }
    lastConfiguration = key;
    revision++;
    if (!interactive) {
      cancelHandoff();
      canvas.removeAttribute("data-frame-ready");
      armDeadline(revision);
    }
    send({
      type: "configure",
      configuration,
      size: measured,
      revision,
    });
  };
  const visibility = () => {
    send({ type: "visibility", visible: visible && !document.hidden });
    if (!visible || document.hidden) {
      releasePointer();
      cancelHandoff();
    } else {
      scheduleWorker();
      configure();
      handoff();
    }
  };
  const pointer = (event: PointerEvent) => {
    if (!interactive || failed) {
      return;
    }
    if (event.type === "pointerdown" && event.isPrimary && event.button === 0) {
      control.setPointerCapture(event.pointerId);
      captured = event.pointerId;
    }
    if (event.type === "pointerup" || event.type === "pointercancel") {
      releasePointer();
    }
    const bounds = canvas.getBoundingClientRect();
    const data: LanyardPointer = {
      type: event.type as LanyardPointer["type"],
      x: ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      y: -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
      clientX: event.clientX,
      clientY: event.clientY,
      button: event.button,
      isPrimary: event.isPrimary,
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      time: performance.now(),
    };
    send({ type: "pointer", pointer: data });
  };

  const onWorkerMessage = ({ data }: MessageEvent<LanyardEvent>) => {
    if (!alive || failed) {
      return;
    }
    if (data.type === "error") {
      keepStatic();
    } else if (data.type === "ready" && data.revision === revision) {
      clearTimeout(deadline);
      readyRevision = data.revision;
      canvas.dataset.frameReady = "true";
      handoff();
    } else if (data.type === "side") {
      describe(data.back);
    } else if (data.type === "cursor" && interactive) {
      canvas.style.cursor = data.value;
    }
  };

  const startWorker = () => {
    startupIdle = undefined;
    startupFrame = 0;
    if (!alive || failed || worker || !visible || document.hidden) {
      return;
    }
    if (
      typeof Worker === "function" &&
      "transferControlToOffscreen" in canvas
    ) {
      try {
        worker = new Worker(new URL("./lanyard.worker.ts", import.meta.url), {
          type: "module",
        });
        worker.onmessage = onWorkerMessage;
        worker.onerror = (event) => {
          event.preventDefault();
          keepStatic();
        };
        const offscreen = canvas.transferControlToOffscreen();
        const measured = size();
        lastConfiguration = JSON.stringify([configuration, measured]);
        worker.postMessage(
          {
            type: "init",
            canvas: offscreen,
            configuration,
            size: measured,
            revision,
          } satisfies LanyardCommand,
          [offscreen]
        );
        armDeadline(revision);
      } catch {
        keepStatic();
      }
    } else {
      keepStatic();
    }

    send({ type: "visibility", visible: visible && !document.hidden });
  };
  const resizeObserver = new ResizeObserver(configure);
  const intersection = new IntersectionObserver(([entry]) => {
    if (!alive) {
      return;
    }
    visible = entry.isIntersecting;
    visibility();
  });
  const pointerEvents = [
    "pointerdown",
    "pointermove",
    "pointerup",
    "pointercancel",
    "pointerleave",
  ] as const;
  const updateConfiguration = () => {
    configuration = readConfiguration();
    describe(control.ariaPressed === "true");
    configure();
  };

  // Keyboard and assistive clicks have no pointer sequence. Mouse and
  // touch activation are hit-tested against the actual mesh in the worker.
  control.onclick = (event) => {
    if (event.detail === 0) {
      send({ type: "flip" });
    }
  };
  control.onlostpointercapture = (event) => {
    if (event.pointerId === captured) {
      captured = undefined;
      send({ type: "cancel" });
    }
  };
  const changes = new MutationObserver(updateConfiguration);
  changes.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  changes.observe(container, {
    attributes: true,
    attributeFilter: ["data-config"],
  });
  resizeObserver.observe(container);
  intersection.observe(container);
  window.addEventListener("resize", configure);
  document.addEventListener("visibilitychange", visibility);
  motion.addEventListener("change", updateConfiguration);
  for (const type of pointerEvents) {
    container.addEventListener(type, pointer);
  }

  // Avoid fetching Three.js or allocating a WebGL context for an unseen hero.
  function scheduleWorker() {
    if (failed || worker || startupIdle !== undefined || startupFrame) {
      return;
    }
    if (typeof window.requestIdleCallback === "function") {
      startupIdle = window.requestIdleCallback(startWorker, { timeout: 200 });
    } else {
      startupFrame = requestAnimationFrame(() => {
        startupFrame = requestAnimationFrame(startWorker);
      });
    }
  }

  return () => {
    alive = false;
    changes.disconnect();
    if (startupIdle !== undefined) {
      window.cancelIdleCallback(startupIdle);
    }
    cancelAnimationFrame(startupFrame);
    cancelHandoff();
    clearTimeout(deadline);
    worker?.terminate();
    releasePointer();
    control.remove();
    resizeObserver.disconnect();
    intersection.disconnect();
    window.removeEventListener("resize", configure);
    document.removeEventListener("visibilitychange", visibility);
    motion.removeEventListener("change", updateConfiguration);
    for (const type of pointerEvents) {
      container.removeEventListener(type, pointer);
    }
  };
}

class LanyardBadge extends HTMLElement {
  private dispose?: () => void;
  connectedCallback() {
    this.dispose = mountBadge(this);
  }
  disconnectedCallback() {
    this.dispose?.();
  }
}

customElements.define("lanyard-badge", LanyardBadge);
