import { ExtrudeGeometry, Path, Shape, ShapeGeometry } from "three";
import { BEVEL, cardLayout, CLAMP_BODY, THICKNESS } from "./layout";

const traceRoundedRect = (
  path: Path,
  {
    x,
    y,
    width,
    height,
    radius,
  }: { x: number; y: number; width: number; height: number; radius: number }
) => {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  const k = r * 0.4477;
  path.moveTo(x + r, y);
  path.lineTo(x + width - r, y);
  path.bezierCurveTo(x + width - k, y, x + width, y + k, x + width, y + r);
  path.lineTo(x + width, y + height - r);
  path.bezierCurveTo(
    x + width,
    y + height - k,
    x + width - k,
    y + height,
    x + width - r,
    y + height
  );
  path.lineTo(x + r, y + height);
  path.bezierCurveTo(x + k, y + height, x, y + height - k, x, y + height - r);
  path.lineTo(x, y + r);
  path.bezierCurveTo(x, y + k, x + k, y, x + r, y);
};

export function buildCardGeometry() {
  const { width, height, radius, slot } = cardLayout;
  const outline = new Shape();
  traceRoundedRect(outline, {
    x: -width / 2 + BEVEL,
    y: -height / 2 + BEVEL,
    width: width - BEVEL * 2,
    height: height - BEVEL * 2,
    radius: Math.max(radius - BEVEL, 0.005),
  });
  const hole = new Path();
  traceRoundedRect(hole, {
    x: -slot.width / 2 - BEVEL,
    y: slot.y - slot.height / 2 - BEVEL,
    width: slot.width + BEVEL * 2,
    height: slot.height + BEVEL * 2,
    radius: slot.height / 2 + BEVEL,
  });
  outline.holes.push(hole);
  const body = new ExtrudeGeometry(outline, {
    depth: THICKNESS,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 5,
    curveSegments: 24,
  });
  body.translate(0, 0, -THICKNESS / 2);
  const face = new ShapeGeometry(outline, 24);
  const position = face.getAttribute("position");
  const uv = face.getAttribute("uv");
  for (let i = 0; i < position.count; i++) {
    uv.setXY(
      i,
      (position.getX(i) + width / 2) / width,
      (position.getY(i) + height / 2) / height
    );
  }
  uv.needsUpdate = true;
  return { body, face };
}

export const buildClampGeometry = (width: number) => {
  const shape = new Shape();
  const w = width * 1.16;
  traceRoundedRect(shape, {
    x: -w / 2 + 0.014,
    y: -CLAMP_BODY / 2 + 0.014,
    width: w - 0.028,
    height: CLAMP_BODY - 0.028,
    radius: 0.024,
  });
  const geometry = new ExtrudeGeometry(shape, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 6,
    curveSegments: 10,
  });
  geometry.translate(0, 0, -0.01);
  return geometry;
};
