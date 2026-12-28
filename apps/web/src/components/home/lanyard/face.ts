import type { LanyardDictionary } from "./configuration";
import { cardLayout, strapWidth } from "./layout";

export const FONT = 'Arial, "Helvetica Neue", sans-serif';
export const WIDTH = 716;
export const HEIGHT = 1000;

// One row of the strap, in the same coordinates as the printed face.
const band = (strapWidth * HEIGHT) / cardLayout.height;
export const weavePattern = {
  width: band,
  height: 6,
  fabric: "#1f1f20",
  edge: "#111",
  threads: [
    { path: `M0 1H${band}`, color: "#303033", width: 1 },
    {
      path: `M${band / 2 - 3} 0v5 M${band / 2 + 3} 0v5`,
      color: "#48484b",
      width: 1.5,
    },
  ],
};

export const portrait = {
  x: 178,
  y: 243,
  radius: 94,
  border: 10,
  color: "#4a5960",
  cropX: 0.15,
  cropY: 0.04,
  cropSize: 0.7,
};

export const front = {
  status: { x: 458, y: 229, maxWidth: 190, size: 28 },
  pass: { x: 83, y: 391, maxWidth: 550, size: 24, letterSpacing: 3.6 },
  name: { x: 83, y: 455, maxWidth: 550, size: 75, maxLines: 2, lineHeight: 76 },
  summary: {
    x: 83,
    y: 580,
    maxWidth: 550,
    size: 25,
    maxLines: 3,
    lineHeight: 30,
  },
  summaryGap: 16,
};

export const details = [
  { x: 83, y: 720, width: 150 },
  { x: 248, y: 720, width: 190 },
  { x: 83, y: 790, width: 170 },
];

export const frontColors = {
  light: {
    status: "#00b359",
    pass: "#8a8177",
    name: "#111111",
    summary: "#666666",
    pill: "#f5f5f5",
    border: "#e5e5e5",
    label: "#666666",
  },
  dark: {
    status: "#00e676",
    pass: "#8c7f72",
    name: "#f4f0ea",
    summary: "#948d82",
    pill: "#141414",
    border: "#2c2c2c",
    label: "#a3a3a3",
  },
};

export function summaryText(profile: LanyardDictionary["badgeProfile"]) {
  const [lead, ...rest] = profile.summary.split("\n");
  return [[profile.handle, lead].filter(Boolean).join(" · "), ...rest].join(
    "\n"
  );
}

// These are the same decorative social marks used on the original badge.
const GITHUB_PATH =
  "M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z";
const LINKEDIN_PATH =
  "M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z";

export const socialMarks = [
  { path: GITHUB_PATH, x: 83 },
  { path: LINKEDIN_PATH, x: 143 },
];
