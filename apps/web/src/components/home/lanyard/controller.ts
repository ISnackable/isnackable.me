import { badgeConfiguration } from "./configuration";
import styles from "./lanyard.module.css";
import {
  type LanyardCommand,
  type LanyardConfiguration,
  type LanyardEvent,
  type LanyardPointer,
  type LanyardSize,
  pointerEvents,
} from "./protocol";

function mountBadge(container: HTMLElement) {
  const overlay = container.querySelector<HTMLElement>("[data-preview]");
  if (!container.dataset.config || !overlay) {
    return;
  }
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const readConfiguration = (): LanyardConfiguration => ({
    ...badgeConfiguration.parse(JSON.parse(container.dataset.config ?? "{}")),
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
  const canvas = document.createElement("canvas");
  canvas.className = styles.canvas;
  canvas.setAttribute("aria-hidden", "true");
  control.append(canvas);
  container.append(control);
  container.dataset.state = "loading";
  const listeners = new AbortController();
  const { signal } = listeners;
  let visible = false;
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
    if (control.disabled) {
      canvas.style.removeProperty("opacity");
    }
  };
  const releasePointer = () => {
    if (captured !== undefined && control.hasPointerCapture(captured)) {
      control.releasePointerCapture(captured);
    }
    captured = undefined;
  };
  const keepStatic = () => {
    if (signal.aborted) {
      return;
    }
    stop();
    control.disabled = true;
    describe(false);
    canvas.remove();
    container.dataset.state = "static";
  };
  const armDeadline = (pendingRevision: number) => {
    clearTimeout(deadline);
    deadline = setTimeout(() => {
      if (
        control.disabled &&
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
  // Decode once in the page. Workers cannot decode SVG blobs reliably.
  // A fixed-size raster also handles SVGs with a viewBox but no intrinsic size.
  const portrait = overlay.querySelector("img") ?? new Image();
  let requestedPortrait: string | undefined;
  let portraitRevision = 0;
  const updatePortrait = () => {
    const url = configuration.avatarUrl;
    if (url === requestedPortrait) {
      return;
    }
    requestedPortrait = url;
    const current = ++portraitRevision;
    if (!url) {
      portrait.removeAttribute("src");
      return;
    }
    if (portrait.src !== url) {
      portrait.crossOrigin = "anonymous";
      portrait.src = url;
    }
    portrait
      .decode()
      .then(() => {
        if (!worker || current !== portraitRevision) {
          return;
        }
        const surface = new OffscreenCanvas(512, 512);
        const context = surface.getContext("2d");
        if (!context) {
          keepStatic();
          return;
        }
        context.drawImage(portrait, 0, 0, surface.width, surface.height);
        const image = surface.transferToImageBitmap();
        worker.postMessage(
          { type: "portrait", image } satisfies LanyardCommand,
          [image]
        );
      })
      .catch(() => {
        if (current === portraitRevision) {
          keepStatic();
        }
      });
  };
  const handoff = () => {
    if (
      signal.aborted ||
      !control.disabled ||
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
        signal.aborted ||
        current !== revision ||
        !visible ||
        document.hidden
      ) {
        return;
      }
      animation?.cancel();
      animation = null;
      send({ type: "reveal", revision });
      if (signal.aborted) {
        return;
      }
      control.disabled = false;
      container.dataset.state = "live";
    };
    // A worker message can precede OffscreenCanvas compositing. Leave the
    // preview in place for two browser frames before exposing the canvas.
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (signal.aborted || current !== revision) {
          return;
        }
        canvas.style.opacity = "1";
        animation = overlay.animate(
          { opacity: [1, 0] },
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
    if (signal.aborted || !worker || !visible) {
      return;
    }
    const measured = size();
    const key = JSON.stringify([configuration, measured]);
    if (key === lastConfiguration) {
      return;
    }
    lastConfiguration = key;
    revision++;
    if (control.disabled) {
      cancelHandoff();
      armDeadline(revision);
    }
    send({
      type: "configure",
      configuration,
      size: measured,
      revision,
    });
    updatePortrait();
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
  const pointer = (type: LanyardPointer["type"], event: PointerEvent) => {
    if (control.disabled) {
      return;
    }
    if (type === "pointerdown" && event.isPrimary && event.button === 0) {
      control.setPointerCapture(event.pointerId);
      captured = event.pointerId;
    }
    if (type === "pointerup" || type === "pointercancel") {
      releasePointer();
    }
    const bounds = canvas.getBoundingClientRect();
    const data: LanyardPointer = {
      type,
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
    if (signal.aborted) {
      return;
    }
    if (data.type === "error") {
      keepStatic();
    } else if (data.type === "ready" && data.revision === revision) {
      clearTimeout(deadline);
      readyRevision = data.revision;
      handoff();
    } else if (data.type === "side") {
      describe(data.back);
    } else if (data.type === "cursor" && !control.disabled) {
      canvas.style.cursor = data.value;
    }
  };

  const startWorker = () => {
    startupIdle = undefined;
    startupFrame = 0;
    if (signal.aborted || worker || !visible || document.hidden) {
      return;
    }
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
      updatePortrait();
    } catch {
      keepStatic();
    }
  };
  const resizeObserver = new ResizeObserver(configure);
  const intersection = new IntersectionObserver(([entry]) => {
    if (signal.aborted) {
      return;
    }
    visible = entry.isIntersecting;
    visibility();
  });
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
  window.addEventListener("resize", configure, { signal });
  document.addEventListener("visibilitychange", visibility, { signal });
  motion.addEventListener("change", updateConfiguration, { signal });
  for (const type of pointerEvents) {
    container.addEventListener(type, (event) => pointer(type, event), {
      signal,
    });
  }

  // Avoid fetching Three.js or allocating a WebGL context for an unseen hero.
  function scheduleWorker() {
    if (signal.aborted || worker || startupIdle !== undefined || startupFrame) {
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

  function stop() {
    listeners.abort();
    changes.disconnect();
    if (startupIdle !== undefined) {
      window.cancelIdleCallback(startupIdle);
    }
    cancelAnimationFrame(startupFrame);
    cancelHandoff();
    clearTimeout(deadline);
    worker?.terminate();
    worker = null;
    releasePointer();
    resizeObserver.disconnect();
    intersection.disconnect();
  }

  return () => {
    stop();
    control.remove();
  };
}

class LanyardBadge extends HTMLElement {
  private dispose?: () => void;
  connectedCallback() {
    this.dispose = mountBadge(this);
  }
  disconnectedCallback() {
    this.dispose?.();
    this.dispose = undefined;
  }
}

customElements.define("lanyard-badge", LanyardBadge);
