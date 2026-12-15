import en from "@repo/internationalization/messages/en.json";
import { JSDOM } from "jsdom";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import MusicPlayer from "../src/components/home/MusicPlayer.astro";
import type { Track } from "../src/components/home/music-player";
import { render } from "./render";

const labels = en.web.home.music;

const tracks: Track[] = ["A", "B", "C"].map((title) => ({
  title,
  artist: "Artist",
  cover: `https://example.com/${title}.jpg`,
  src: `https://example.com/${title}.mp3`,
}));

let container: HTMLDivElement;
const { window } = new JSDOM("", { pretendToBeVisual: true });
const { document, HTMLMediaElement, KeyboardEvent, Event } = window;
let markup: string;
let scheduledFrame: number;
let canceledFrame: number;
let compact: boolean;
beforeAll(async () => {
  markup = await render(MusicPlayer, { labels, tracks });
  vi.stubGlobal("HTMLElement", window.HTMLElement);
  vi.stubGlobal("customElements", window.customElements);
  await import("../src/components/home/music-player");
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("document", document);
  scheduledFrame = 0;
  canceledFrame = 0;
  compact = false;
  vi.stubGlobal("requestAnimationFrame", () => ++scheduledFrame);
  vi.stubGlobal("cancelAnimationFrame", (id: number) => {
    canceledFrame = id;
  });
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: compact && query === "(max-width: 48rem)",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(
    () => undefined
  );
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(
    () => undefined
  );
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  container = document.createElement("div");
  document.body.append(container);
});

afterEach(() => {
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderPlayer(playlist: Track[]) {
  if (!container.firstElementChild) {
    container.innerHTML = markup;
  }
  container
    .querySelector("music-player")
    ?.setAttribute("data-tracks", JSON.stringify(playlist));
}
function renderVisibility(mode: "visible" | "hidden") {
  if (!container.firstElementChild) {
    renderPlayer(tracks);
  }
  container
    .querySelector("music-player")
    ?.toggleAttribute("hidden", mode === "hidden");
}
function nextTrack() {
  const button = container.querySelector<HTMLButtonElement>(
    'button[aria-label="Next"]'
  );
  if (!button) {
    throw new Error("Expected the Next track button");
  }
  button.click();
  vi.advanceTimersByTime(800);
}

function expectTrack(track: Track) {
  expect(container.querySelector("audio")?.src).toBe(track.src);
  expect(container.querySelector("img")?.src).toBe(track.cover);
  expect(container.querySelector("img")?.alt).toBe(
    `${track.title} — ${track.artist}`
  );
}

test("preloaded metadata is displayed when the player mounts", () => {
  vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockReturnValue(132);
  renderPlayer(tracks);
  expect(container.querySelector(".total")?.textContent).toBe("2:12");
});

test("CMS title, artwork and audio edits start a consistent new playback session", () => {
  renderPlayer(tracks);
  const original = container.querySelector("audio");
  container.querySelector<HTMLButtonElement>('[data-action="next"]')?.click();
  const edited = tracks.map((track) => ({
    ...track,
    title: `${track.title} edited`,
    cover: track.cover.replace(".jpg", "-edited.jpg"),
    src: track.src.replace(".mp3", "-edited.mp3"),
  }));
  renderPlayer(edited);
  vi.advanceTimersByTime(800);
  expect(container.querySelector("audio")).not.toBe(original);
  expectTrack(edited[0]);
  nextTrack();
  expectTrack(edited[1]);
});

test("removing the selected track cannot leave invalid playback indexes", () => {
  renderPlayer(tracks);
  nextTrack();
  nextTrack();
  expectTrack(tracks[2]);
  renderPlayer([tracks[0]]);
  expectTrack(tracks[0]);
  nextTrack();
  expectTrack(tracks[0]);
});

test("reordered tracks follow the new editorial order", () => {
  renderPlayer(tracks);
  nextTrack();
  renderPlayer([tracks[2], tracks[0], tracks[1]]);
  expectTrack(tracks[2]);
  nextTrack();
  expectTrack(tracks[0]);
});

test("equivalent CMS data preserves the current track and does not reload audio", () => {
  renderPlayer(tracks);
  nextTrack();
  const audio = container.querySelector("audio");
  const loads = vi.mocked(HTMLMediaElement.prototype.load).mock.calls.length;
  renderPlayer(tracks.map((track) => ({ ...track })));
  expectTrack(tracks[1]);
  expect(container.querySelector("audio")).toBe(audio);
  expect(HTMLMediaElement.prototype.load).toHaveBeenCalledTimes(loads);
});

test("responsive artwork survives track changes and CMS edits", () => {
  const responsive = tracks.map((track) => ({
    ...track,
    coverSrcSet: `${track.cover}?w=240 240w, ${track.cover}?w=480 480w`,
  }));
  renderPlayer(responsive);
  nextTrack();
  expect(container.querySelector("img")?.getAttribute("srcset")).toBe(
    responsive[1].coverSrcSet
  );
  expect(container.querySelector("img")?.sizes).toBe(
    "(min-width: 768px) 240px, 145px"
  );
  const edited = responsive.map((track) => ({
    ...track,
    coverSrcSet: `${track.cover}?w=240&q=60 240w`,
  }));
  renderPlayer(edited);
  expectTrack(edited[0]);
  expect(container.querySelector("img")?.getAttribute("srcset")).toBe(
    edited[0].coverSrcSet
  );
});

test("an empty playlist removes the player and stops its audio", () => {
  renderPlayer(tracks);
  renderPlayer([]);
  expect(container.querySelector("music-player")).toBeNull();
  expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
});

test("restoring a hidden player preserves the selected audio source and artwork", () => {
  renderVisibility("visible");
  nextTrack();
  expectTrack(tracks[1]);
  const audio = container.querySelector("audio");
  const loads = vi.mocked(HTMLMediaElement.prototype.load).mock.calls.length;
  renderVisibility("hidden");
  renderVisibility("visible");
  expect(container.querySelector("audio")).toBe(audio);
  expectTrack(tracks[1]);
  expect(HTMLMediaElement.prototype.load).toHaveBeenCalledTimes(loads);
});

test("hiding the player suspends and reuses the audio connection until the player is removed", () => {
  const createSource = vi.fn(() => ({ connect: vi.fn() }));
  const suspend = vi.fn().mockResolvedValue(undefined);
  const resume = vi.fn().mockResolvedValue(undefined);
  const close = vi.fn().mockResolvedValue(undefined);
  const createAnalyser = vi.fn(() => ({
    frequencyBinCount: 128,
    connect: vi.fn(),
    getByteFrequencyData: vi.fn(),
  }));
  vi.stubGlobal(
    "AudioContext",
    class {
      state = "running";
      destination = {};
      createMediaElementSource = createSource;
      suspend = suspend;
      resume = resume;
      close = close;
      createAnalyser = createAnalyser;
    }
  );
  renderVisibility("visible");
  container.querySelector("audio")?.dispatchEvent(new Event("play"));
  expect(createSource).toHaveBeenCalledTimes(1);
  renderVisibility("hidden");
  expect(suspend).toHaveBeenCalledTimes(1);
  expect(close).not.toHaveBeenCalled();
  renderVisibility("visible");
  container.querySelector("audio")?.dispatchEvent(new Event("play"));
  expect(createSource).toHaveBeenCalledTimes(1);
  expect(resume).toHaveBeenCalled();
  container.replaceChildren();
  expect(close).toHaveBeenCalledTimes(1);
});

test("player shortcuts leave unrelated buttons and editable fields alone", () => {
  renderPlayer(tracks);
  for (const tag of ["button", "textarea", "input"]) {
    const control = document.createElement(tag);
    container.append(control);
    const key = new KeyboardEvent("keydown", {
      key: " ",
      bubbles: true,
      cancelable: true,
    });

    control.dispatchEvent(key);
    expect(key.defaultPrevented).toBe(false);
  }
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
});

test("a slider arrow seeks once and prevents page scrolling", () => {
  renderPlayer(tracks);
  const audio = container.querySelector("audio");
  const slider = container.querySelector('[role="slider"]');
  if (!(audio && slider)) {
    throw new Error("Expected the audio and seek slider");
  }
  Object.defineProperty(audio, "duration", { configurable: true, value: 100 });
  const key = new KeyboardEvent("keydown", {
    key: "ArrowRight",
    bubbles: true,
    cancelable: true,
  });
  slider.dispatchEvent(key);
  expect(audio.currentTime).toBe(5);
  expect(slider.getAttribute("aria-valuetext")).toBe("0:05 / 1:40");
  expect(key.defaultPrevented).toBe(true);
});

test("the focused artwork retains scoped player shortcuts", () => {
  renderPlayer(tracks);
  const artwork = container.querySelector<HTMLElement>(".mask");
  if (!artwork) {
    throw new Error("Expected focusable artwork");
  }

  artwork.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "s",
      bubbles: true,
      cancelable: true,
    })
  );
  expect(
    container
      .querySelector('[aria-label="Shuffle"]')
      ?.classList.contains("is-active")
  ).toBe(true);
});

test("artwork shortcuts preserve browser shortcuts and native zoom activation", () => {
  renderPlayer(tracks);
  const artwork = container.querySelector<HTMLButtonElement>(".mask");
  const shuffle = container.querySelector('[aria-label="Shuffle"]');
  expect(artwork?.tagName).toBe("BUTTON");
  const save = new KeyboardEvent("keydown", {
    key: "s",
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
  });
  artwork?.dispatchEvent(save);
  expect(save.defaultPrevented).toBe(false);
  expect(shuffle?.getAttribute("aria-pressed")).toBe("false");
  artwork?.click();
  expect(artwork?.getAttribute("aria-pressed")).toBe("true");
  document.body.click();
  expect(artwork?.getAttribute("aria-pressed")).toBe("false");
});

test("reduced motion stops animation frames even while audio is playing", () => {
  const preference = {
    matches: true,
    addEventListener: vi.fn<(event: string, listener: () => void) => void>(),
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal("matchMedia", () => preference);
  renderPlayer(tracks);
  container.querySelector("audio")?.dispatchEvent(new Event("play"));
  expect(container.querySelector(".is-playing")).not.toBeNull();
  expect(scheduledFrame).toBe(0);

  preference.matches = false;

  for (const [, listener] of preference.addEventListener.mock.calls) {
    (listener as () => void)();
  }
  expect(scheduledFrame).toBe(1);
});

test("restoring the player resumes visual updates without replacing the track", () => {
  renderPlayer(tracks);
  const audio = container.querySelector("audio");
  audio?.dispatchEvent(new Event("play"));
  expect(scheduledFrame).toBe(1);
  renderVisibility("hidden");
  expect(canceledFrame).toBe(scheduledFrame);
  renderVisibility("visible");
  expect(scheduledFrame).toBe(2);
  expect(container.querySelector("audio")).toBe(audio);
});

test("the compact player skips animation frames for hidden effects", () => {
  compact = true;
  renderPlayer(tracks);
  container.querySelector("audio")?.dispatchEvent(new Event("play"));
  expect(container.querySelector(".is-playing")).not.toBeNull();
  expect(scheduledFrame).toBe(0);
});

test("a failed media request restores the play button", () => {
  renderPlayer(tracks);
  const audio = container.querySelector("audio");
  audio?.dispatchEvent(new Event("play"));
  audio?.dispatchEvent(new Event("error"));
  expect(container.querySelector(".is-playing")).toBeNull();
  expect(container.querySelector('[data-action="toggle"]')?.ariaLabel).toBe(
    labels.play
  );
});
