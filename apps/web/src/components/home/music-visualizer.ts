const COLS = 10;
const ROWS = 10;
const BAND_RANGES: [number, number][] = [
  [0, 1],
  [1, 3],
  [3, 6],
  [6, 10],
  [10, 16],
  [16, 24],
  [24, 36],
  [36, 52],
  [52, 74],
  [74, 100],
];
const sineOut = (x: number) => Math.sin((x * Math.PI) / 2);
const sineIn = (x: number) => 1 - Math.cos((x * Math.PI) / 2);
const sineInOut = (x: number) => -(Math.cos(Math.PI * x) - 1) / 2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const PART_A_DUR = 1.5;
const PART_A_TO = 11;
const PART_A_STEP = 3 / (COLS - 1);
const PART_B_DUR = 1;
const SCALE_FROM = 0.133;
const SCALE_TO = 0.8;

function partAColumnY(time: number, col: number): number {
  const local = time - col * PART_A_STEP;
  const period = PART_A_DUR * 2;
  const cyc = ((local % period) + period) % period;
  if (cyc < PART_A_DUR) {
    return PART_A_TO * sineInOut(cyc / PART_A_DUR);
  }
  return PART_A_TO * sineInOut(1 - (cyc - PART_A_DUR) / PART_A_DUR);
}
function partBColumn(time: number, col: number) {
  const local = time - col / COLS;
  const period = PART_B_DUR * 2;
  const cyc = ((local % period) + period) % period;
  return cyc < PART_B_DUR
    ? sineOut(cyc / PART_B_DUR)
    : sineIn(1 - (cyc - PART_B_DUR) / PART_B_DUR);
}

const SPIN_MAX = 0.4375;
const BURST_DURATION = 620;

function bandEnergy(data: Uint8Array, column: number) {
  const [start, end] = BAND_RANGES[column];
  let sum = 0;
  for (let bin = start; bin < end; bin++) {
    sum += data[bin];
  }
  return Math.sqrt(sum / (end - start) / 255);
}

/** Web Audio supplies the frequency bands. Motion runs only during playback or a transition. */
export function createVisualizer(container: HTMLElement) {
  const columns = Array.from(
    container.querySelectorAll<SVGGElement>("[data-column]")
  );
  const circles = columns.map((col) => col.querySelectorAll("circle"));
  const disc = container.querySelector<HTMLElement>(".spin")?.style;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  // The compact layout hides the scales and disables record rotation.
  const compact = matchMedia("(max-width: 48rem)");
  const data = new Uint8Array(128);
  let visible = typeof IntersectionObserver === "undefined";
  let disposed = false;
  let analyser: AnalyserNode | undefined;
  let frame = 0;
  let elapsed = 50;
  let last = 0;
  let playing = false;
  let zoomed = false;
  let rotation = 0;
  let velocity = 0;
  let burst = 0;
  let start = 0;

  function drawScales(time: number) {
    if (analyser) {
      analyser.getByteFrequencyData(data);
    }
    const freqData = analyser ? data : null;
    for (let c = 0; c < columns.length; c++) {
      const energy = freqData ? bandEnergy(freqData, c) : 0;
      const bobGain = freqData ? 0.4 + energy : 1;
      const scaleGain = freqData ? 0.5 + energy : 1;
      const ay = partAColumnY(time, c) * bobGain;
      columns[c].style.transform = `translate(${c * 10}px, ${ay}px)`;
      // The ten circles in a column share one phase and scale.
      const phase = partBColumn(time, c);
      const amplitude = lerp(77, c, phase);
      const scale = lerp(SCALE_FROM, SCALE_TO, phase) * scaleGain;
      circles[c].forEach((circle, r) => {
        const ty = amplitude * (1 - (2 * r) / ROWS);
        circle.style.transform = `translateY(${ty}px) scale(${scale})`;
      });
    }
  }
  function paused() {
    return (
      disposed ||
      reduced.matches ||
      compact.matches ||
      !visible ||
      document.hidden ||
      container.hidden
    );
  }
  function tick(now: number) {
    frame = 0;
    if (paused()) {
      return;
    }
    const dt = last ? Math.min(50, now - last) : 16;
    last = now;
    if (playing) {
      elapsed += dt / 1000;
      drawScales(elapsed);
    }
    velocity = playing
      ? velocity + (SPIN_MAX - velocity) * 0.2
      : velocity * 0.96;
    if (velocity < 0.001) {
      velocity = 0;
    }
    const target = Math.round(rotation / 360) * 360;
    rotation = zoomed
      ? rotation + (target - rotation) * 0.08
      : rotation + (velocity * dt) / 16.67;
    const progress = Math.min(1, Math.max(0, (now - start) / BURST_DURATION));
    const offset = burst * (1 - progress) ** 3;
    if (disc) {
      disc.transform = `scale(1.01) rotate(${rotation + offset}deg)`;
    }
    if (
      playing ||
      velocity ||
      offset ||
      (zoomed && Math.abs(target - rotation) > 0.1)
    ) {
      schedule();
    } else {
      last = 0;
    }
  }
  function schedule() {
    if (paused()) {
      if (frame) {
        cancelAnimationFrame(frame);
      }
      frame = 0;
      last = 0;
      if (disc && reduced.matches) {
        disc.transform = "";
      }
    } else if (!frame && (playing || velocity || burst || zoomed)) {
      frame = requestAnimationFrame(tick);
    }
  }
  const observer =
    typeof IntersectionObserver === "undefined"
      ? undefined
      : new IntersectionObserver(([entry]) => {
          visible = entry.isIntersecting;
          schedule();
        });
  observer?.observe(container);
  reduced.addEventListener("change", schedule);
  compact.addEventListener("change", schedule);
  return {
    visibility: schedule,
    play(active: boolean, source?: AnalyserNode) {
      playing = active;
      analyser = source;
      schedule();
    },
    zoom(active: boolean) {
      zoomed = active;
      schedule();
    },
    spin(direction: number) {
      burst = -360 * direction;
      start = performance.now();
      schedule();
    },
    dispose() {
      disposed = true;
      observer?.disconnect();
      compact.removeEventListener("change", schedule);
      cancelAnimationFrame(frame);
      reduced.removeEventListener("change", schedule);
    },
  };
}
