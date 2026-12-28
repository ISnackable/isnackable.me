import type { BadgeConfiguration } from "./configuration";

/** Settings for one revision of the visible badge. */
export interface LanyardConfiguration extends BadgeConfiguration {
  isDark: boolean;
  reducedMotion: boolean;
}

export interface LanyardSize {
  height: number;
  pixelRatio: number;
  width: number;
}

export const pointerEvents = [
  "pointerdown",
  "pointermove",
  "pointerup",
  "pointercancel",
  "pointerleave",
] as const;

export interface LanyardPointer {
  button: number;
  clientX: number;
  clientY: number;
  isPrimary: boolean;
  pointerId: number;
  pointerType: string;
  time: number;
  type: (typeof pointerEvents)[number];
  x: number;
  y: number;
}

export type LanyardEvent =
  | { type: "ready"; revision: number }
  | { type: "cursor"; value: string }
  | { type: "side"; back: boolean }
  | { type: "error"; message: string };

interface FrameSettings {
  configuration: LanyardConfiguration;
  size: LanyardSize;
  revision: number;
}

export type LanyardCommand =
  | (FrameSettings & { type: "init"; canvas: OffscreenCanvas })
  | (FrameSettings & { type: "configure" })
  | { type: "portrait"; image: ImageBitmap }
  | { type: "reveal"; revision: number }
  | { type: "pointer"; pointer: LanyardPointer }
  | { type: "cancel" }
  | { type: "flip" }
  | { type: "visibility"; visible: boolean };
