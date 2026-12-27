import type { BadgeConfiguration } from "./configuration";

/** The page and capture script share the worker’s configuration and frame revisions. */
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
  | { type: "error"; message?: string };
export interface LanyardRenderer {
  cancel(): void;
  configure(
    configuration: LanyardConfiguration,
    size: LanyardSize,
    revision: number
  ): void;
  dispose(): void;
  flip(): void;
  pointer(event: LanyardPointer): void;
  resize(size: LanyardSize): void;
  reveal(revision: number): void;
  setVisible(visible: boolean): void;
}

export type LanyardCommand =
  | {
      type: "init";
      canvas: OffscreenCanvas;
      configuration: LanyardConfiguration;
      size: LanyardSize;
      revision: number;
    }
  | {
      type: "configure";
      configuration: LanyardConfiguration;
      size: LanyardSize;
      revision: number;
    }
  | { type: "reveal"; revision: number }
  | { type: "pointer"; pointer: LanyardPointer }
  | { type: "cancel" }
  | { type: "flip" }
  | { type: "visibility"; visible: boolean };
