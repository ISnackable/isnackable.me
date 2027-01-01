// Shared dimensions only. The server can project the first frame without Three.js.
export const CAMERA_FOV = 11;

export const CAMERA_DISTANCE = 30;

export const VIEW_HEIGHT = 2 * CAMERA_DISTANCE * Math.tan((CAMERA_FOV * Math.PI) / 360);

export const LANYARD_ENTRANCE_RISE = 0.04;

export const LANYARD_ENTRANCE_TILT = (2 * Math.PI) / 180;

export const CARD_TOP = 0.36;

export const ANCHOR_OFFSET = 0.2;

// Measured after the startup simulation settles, in world units.
export const STRAP_STRETCH = 0.051_037;

export const strapWidth = 0.36 * 0.28;

export const THICKNESS = 0.018;

export const BEVEL = 0.007;

export const RING_ANGLE = Math.PI / 2 - 0.7;

export const RING_RADIUS = 0.095;

export const RING_TUBE = 0.0135;

export const EYELET_RADIUS = 0.036;

export const CLAMP_BODY = 0.15;

const cardWidth = 1.611_940_3;
const cardHeight = 2.25;
const ringY = cardHeight / 2 - 0.055;

/** World-space measurements shared by the physical simulation and both card faces. */
export const cardLayout = {
  width: cardWidth,
  height: cardHeight,
  ringY,
  hangY: ringY + RING_RADIUS,
  radius: 0.03 + (cardWidth * 0.2 - 0.03) * 0.3,
  slot: { width: 0.34, height: 0.07, y: cardHeight / 2 - 0.13 },
};
