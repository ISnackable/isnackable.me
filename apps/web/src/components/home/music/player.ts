import { z } from "zod/mini";
import { requireElement } from "@/lib/dom";
import { createVisualizer } from "./visualizer";

const trackList = z.array(
  z.object({
    artist: z.string(),
    cover: z.string(),
    coverSrcSet: z.optional(z.string()),
    src: z.string(),
    title: z.string(),
  })
);
export type Track = z.infer<typeof trackList>[number];

function readTracks(value: string) {
  return trackList.parse(JSON.parse(value));
}

type LoopMode = "off" | "all" | "one";
const nextLoopMode: Record<LoopMode, LoopMode> = {
  off: "all",
  all: "one",
  one: "off",
};

const noop = () => undefined;
function shuffleOrder(pinFirst: number, count: number): number[] {
  const rest = Array.from({ length: count }, (_, i) => i).filter(
    (x) => x !== pinFirst
  );
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [pinFirst, ...rest];
}

function formatTrackTime(seconds: number): string {
  if (!Number.isFinite(seconds)) {
    return "0:00";
  }
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function transitionSound(ctx: AudioContext, bassEnergy: number) {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const startFreq = 440 + bassEnergy * 440;
  const endFreq = startFreq * (2 / 3);
  osc.type = "triangle";
  osc.frequency.setValueAtTime(startFreq, now);
  osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.09);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.06, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.18);
}

function mountPlayer(container: HTMLElement, tracks: Track[]) {
  const audio = requireElement<HTMLAudioElement>(container, "audio");
  const getElement = (selector: string) => requireElement(container, selector);
  const artwork = getElement(".mask");
  const toggle = getElement('[data-action="toggle"]');
  const shuffle = getElement('[data-action="shuffle"]');
  const loop = getElement('[data-action="loop"]');
  const bar = getElement(".bar");
  const fill = getElement(".bar-fill");
  const current = getElement(".current");
  const total = getElement(".total");
  const visual = createVisualizer(container);
  let context: AudioContext | undefined;
  let analyser: AnalyserNode | undefined;
  let index = 0;
  let mode: LoopMode = "off";
  let shuffled = false;
  let order = tracks.map((_, i) => i);

  function setPlayback(playing: boolean) {
    if (playing) {
      try {
        if (!context) {
          context = new AudioContext();
          analyser = context.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.8;
          context.createMediaElementSource(audio).connect(analyser);
          analyser.connect(context.destination);
        }
        context.resume().catch(noop);
      } catch {
        // Audio playback still works when analysis is unavailable.
        analyser = undefined;
      }
    }
    visual.play(playing, analyser);
    container.classList.toggle("is-playing", playing);
    toggle.ariaLabel =
      (playing ? toggle.dataset.pause : toggle.dataset.play) ?? null;
    getElement("[data-pause-icon]").hidden = !playing;
    getElement("[data-play-icon]").hidden = playing;
  }
  function updateProgress() {
    const percent = audio.duration
      ? Math.min(100, (audio.currentTime / audio.duration) * 100)
      : 0;
    const elapsed = formatTrackTime(audio.currentTime);
    const duration = formatTrackTime(audio.duration);
    bar.ariaValueNow = String(Math.round(percent));
    fill.style.width = `${percent}%`;
    if (current.textContent !== elapsed || total.textContent !== duration) {
      current.textContent = elapsed;
      total.textContent = duration;
      bar.ariaValueText = `${elapsed} / ${duration}`;
    }
  }
  function seek(time: number) {
    if (!Number.isFinite(time)) {
      return;
    }
    audio.currentTime = Math.max(0, Math.min(audio.duration || 0, time));
    updateProgress();
  }
  function showTrack(track: Track, direction: number) {
    const image = requireElement<HTMLImageElement>(
      container,
      ".cover:last-child"
    );
    const old = getElement(".ti-layer:last-child");
    const incoming = document.importNode(image, false);
    incoming.className = "cover cover-enter";
    incoming.alt = `${track.title} — ${track.artist}`;
    if (track.coverSrcSet) {
      incoming.srcset = track.coverSrcSet;
    } else {
      incoming.removeAttribute("srcset");
    }
    incoming.src = track.cover;
    image.className = "cover cover-exit";
    image.alt = "";
    image.after(incoming);
    const layer = document.importNode(old, true);
    requireElement(layer, ".artist").textContent = track.artist;
    requireElement(layer, ".track").textContent = track.title;
    layer.style.setProperty("--dx", `${direction * 14}px`);
    old.style.setProperty("--dx", `${direction * -14}px`);
    old.classList.add("ti-abs");
    old.ariaHidden = "true";
    for (const element of old.children) {
      element.classList.remove("ti-enter");
      element.classList.add("ti-exit");
    }
    for (const element of layer.children) {
      element.classList.add("ti-enter");
    }
    old.after(layer);
    setTimeout(() => {
      image.remove();
      old.remove();
    }, 760);
    visual.spin(direction);
  }
  function changeTrack(direction: number, autoplay = !audio.paused) {
    if (direction < 0 && audio.currentTime > 3) {
      seek(0);
      return;
    }
    const next = order.indexOf(index) + direction;
    if ((next >= order.length || next < 0) && mode !== "all") {
      if (direction > 0) {
        audio.pause();
      }
      seek(0);
      return;
    }
    index = order[(next + order.length) % order.length];
    const track = tracks[index];
    if (context && analyser && typeof context.createOscillator === "function") {
      const bins = new Uint8Array(4);
      analyser.getByteFrequencyData(bins);
      transitionSound(context, bins.reduce((a, b) => a + b, 0) / (4 * 255));
    }
    showTrack(track, direction);
    audio.src = track.src;
    updateProgress();
    if (autoplay) {
      audio.play().catch(noop);
    }
  }
  audio.onplay = () => setPlayback(true);
  audio.onpause = () => setPlayback(false);
  audio.onerror = () => setPlayback(false);
  audio.onloadedmetadata = updateProgress;
  audio.ontimeupdate = updateProgress;
  // A preloaded track can have metadata before the custom element upgrades.
  updateProgress();
  audio.onended = () => {
    if (mode === "one") {
      seek(0);
      audio.play().catch(noop);
    } else {
      changeTrack(1, true);
    }
  };
  getElement('[data-action="next"]').onclick = () => changeTrack(1);
  getElement('[data-action="prev"]').onclick = () => changeTrack(-1);
  toggle.onclick = () =>
    audio.paused ? audio.play().catch(noop) : audio.pause();
  shuffle.onclick = () => {
    shuffled = !shuffled;
    shuffle.classList.toggle("is-active", shuffled);
    shuffle.ariaPressed = String(shuffled);
    order = shuffled
      ? shuffleOrder(index, tracks.length)
      : tracks.map((_, i) => i);
  };
  loop.onclick = () => {
    mode = nextLoopMode[mode];
    loop.classList.toggle("is-active", mode !== "off");
    loop.classList.toggle("mode-one", mode === "one");
    loop.ariaPressed = String(mode !== "off");
  };
  function zoom(active: boolean) {
    artwork.ariaPressed = String(active);
    artwork.classList.toggle("is-zoomed", active);
    container.classList.toggle("is-zoomed", active);
    visual.zoom(active);
  }
  function collapse(event: Event) {
    if (
      artwork.ariaPressed === "true" &&
      event.target instanceof Node &&
      !artwork.contains(event.target)
    ) {
      zoom(false);
    }
  }
  artwork.onclick = () => zoom(artwork.ariaPressed !== "true");
  document.addEventListener("click", collapse);
  artwork.onkeydown = (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    switch (event.key.toLowerCase()) {
      case "escape":
        zoom(false);
        break;
      case "s":
        shuffle.click();
        break;
      case "l":
        loop.click();
        break;
      case "arrowright":
        seek(audio.currentTime + 5);
        break;
      case "arrowleft":
        seek(audio.currentTime - 5);
        break;
      default:
        return;
    }
    event.preventDefault();
  };
  bar.onclick = (event) => {
    const rect = bar.getBoundingClientRect();
    if (rect.width) {
      seek(((event.clientX - rect.left) / rect.width) * (audio.duration || 0));
    }
  };
  bar.onkeydown = (event) => {
    const step = (audio.duration || 0) / 20;
    switch (event.key) {
      case "ArrowUp":
      case "ArrowRight":
        seek(audio.currentTime + step);
        break;
      case "ArrowDown":
      case "ArrowLeft":
        seek(audio.currentTime - step);
        break;
      case "Home":
        seek(0);
        break;
      case "End":
        seek(audio.duration || 0);
        break;
      default:
        return;
    }
    event.preventDefault();
  };
  const visibility = () => {
    visual.visibility();
    if (document.hidden || container.hidden) {
      context?.suspend().catch(noop);
    } else if (!audio.paused) {
      context?.resume().catch(noop);
    }
  };
  document.addEventListener("visibilitychange", visibility);
  return {
    visibility,
    dispose() {
      document.removeEventListener("click", collapse);
      document.removeEventListener("visibilitychange", visibility);
      audio.pause();
      context?.close().catch(noop);
      visual.dispose();
    },
  };
}

class MusicPlayer extends HTMLElement {
  static observedAttributes = ["hidden", "data-tracks"];
  private player?: ReturnType<typeof mountPlayer>;
  connectedCallback() {
    if (this.dataset.tracks) {
      const tracks = readTracks(this.dataset.tracks);
      if (tracks.length) {
        this.player = mountPlayer(this, tracks);
      }
    }
  }
  disconnectedCallback() {
    this.player?.dispose();
    this.player = undefined;
  }
  attributeChangedCallback(
    name: string,
    previous: string | null,
    value: string | null
  ) {
    if (!this.player || previous === value) {
      return;
    }
    if (name === "hidden") {
      this.player.visibility();
      return;
    }
    const tracks = readTracks(value ?? "[]");
    if (!tracks.length) {
      this.remove();
      return;
    }
    this.disconnectedCallback();
    const [first] = tracks;
    // A media element can only be connected to one Web Audio source.
    const oldAudio = requireElement<HTMLAudioElement>(this, "audio");
    const audio = document.importNode(oldAudio, false);
    audio.src = first.src;
    oldAudio.replaceWith(audio);
    const image = requireElement<HTMLImageElement>(this, ".cover:last-child");
    image.src = first.cover;
    image.alt = `${first.title} — ${first.artist}`;
    if (first.coverSrcSet) {
      image.srcset = first.coverSrcSet;
    } else {
      image.removeAttribute("srcset");
    }
    const layer = requireElement(this, ".ti-layer:last-child");
    requireElement(layer, ".track").textContent = first.title;
    requireElement(layer, ".artist").textContent = first.artist;
    this.player = mountPlayer(this, tracks);
  }
}
customElements.define("music-player", MusicPlayer);
