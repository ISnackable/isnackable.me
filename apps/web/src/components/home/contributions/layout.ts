// The desktop hero has a 576px panel with 9px inset on either side.
const width = 558;

export const left = 30;

export const top = 18;

const gap = 3;

export const weeks = Math.floor((width - left + gap) / (11 + gap));

export const step = (width - left + gap) / weeks;

export const size = step - gap;

export const gridWidth = width - left;

export const gridHeight = 7 * step - gap;

export const viewBox = `0 0 ${width} ${top + gridHeight + 2}`;

export const colors = [0, 28, 52, 76, 100].map((mix) =>
  mix ? `color-mix(in srgb, #34d399 ${mix}%, transparent)` : "var(--muted)",
);
