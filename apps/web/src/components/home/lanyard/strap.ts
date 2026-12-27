import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  type Group,
  Matrix4,
  type PerspectiveCamera,
  Vector3,
} from "three";
import { CLAMP_BODY, EYELET_RADIUS } from "./geometry";
import { JOINTS, type Simulation } from "./simulation";

export const strapWidth = 0.36 * 0.28;
const SAMPLES = 72;
const BAND_COLUMNS = [0, 0.07, 0.93, 1];
const BAND_BEND = [-0.95, -0.28, 0.28, 0.95];
export function buildBandGeometry() {
  const count = SAMPLES;
  const columns = BAND_COLUMNS.length;
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(count * columns * 3), 3)
  );
  geometry.setAttribute(
    "normal",
    new BufferAttribute(new Float32Array(count * columns * 3), 3)
  );
  geometry.setAttribute(
    "uv",
    new BufferAttribute(new Float32Array(count * columns * 2), 2)
  );
  const index: number[] = [];
  for (let i = 0; i < count - 1; i++) {
    for (let c = 0; c < columns - 1; c++) {
      const a = i * columns + c;
      index.push(a, a + columns, a + 1, a + 1, a + columns, a + columns + 1);
    }
  }
  geometry.setIndex(index);
  return geometry;
}

/** Reuse spline samples and scratch vectors on every frame of the same badge. */
export function createStrapUpdater(
  sim: Simulation,
  camera: PerspectiveCamera,
  bandGeometry: BufferGeometry,
  clampGroup: Group,
  tileRatio: number
) {
  const controls: Vector3[] = [];
  const mouth = new Vector3();
  const tuck = new Vector3();
  const curve = new CatmullRomCurve3(controls, false, "centripetal");
  const points = Array.from({ length: SAMPLES }, () => new Vector3());
  const sides = Array.from({ length: SAMPLES }, () => new Vector3());
  const bends = BAND_BEND.map((angle): [number, number] => [
    Math.cos(angle),
    Math.sin(angle),
  ]);
  const work = {
    tangent: new Vector3(),
    toCamera: new Vector3(),
    basis: new Matrix4(),
    up: new Vector3(),
    across: new Vector3(),
    facing: new Vector3(),
    end: new Vector3(),
  };

  // Follow the simulated joints, then tuck the end into the metal clip.
  function sampleStrap() {
    const hang = sim.nodes[JOINTS];
    const reach = EYELET_RADIUS + CLAMP_BODY + 0.05;
    let guide = JOINTS - 1;
    while (guide > 0 && sim.nodes[guide].distanceTo(hang) < reach * 1.1) {
      guide--;
    }
    const axis = work.up.subVectors(sim.nodes[guide], hang);
    if (axis.lengthSq() < 1e-8) {
      axis.set(0, 1, 0).applyQuaternion(sim.body.quaternion);
    }
    axis.normalize();
    mouth.copy(hang).addScaledVector(axis, reach);
    tuck.copy(hang).addScaledVector(axis, EYELET_RADIUS + CLAMP_BODY * 0.35);
    controls.length = 0;
    for (let i = 0; i <= guide; i++) {
      controls.push(sim.nodes[i]);
    }
    controls.push(mouth, tuck);
    curve.updateArcLengths();
    for (let i = 0; i < SAMPLES; i++) {
      curve.getPointAt(i / (SAMPLES - 1), points[i]);
    }
    return axis;
  }

  return function updateStrap() {
    const axis = sampleStrap();
    const length = curve.getLength();
    const held = 1 - mouth.distanceTo(tuck) / Math.max(length, 0.001);
    const position = bandGeometry.getAttribute("position");
    const normal = bandGeometry.getAttribute("normal");
    const uv = bandGeometry.getAttribute("uv");
    const columns = BAND_COLUMNS.length;
    const restLength = sim.rest * JOINTS;
    const repeats = restLength / (strapWidth * tileRatio);
    const width =
      strapWidth / Math.max(1, length / Math.max(restLength, 0.001)) ** 0.35;
    const { tangent, toCamera, across, facing } = work;
    for (let i = 0; i < SAMPLES; i++) {
      tangent.subVectors(
        points[Math.min(SAMPLES - 1, i + 1)],
        points[Math.max(0, i - 1)]
      );
      if (tangent.lengthSq() < 1e-12) {
        tangent.set(0, -1, 0);
      }
      tangent.normalize();
      toCamera.subVectors(camera.position, points[i]).normalize();
      const side = sides[i].crossVectors(toCamera, tangent);
      if (side.lengthSq() < 1e-10) {
        side.copy(i > 0 ? sides[i - 1] : work.across.set(1, 0, 0));
      }
      side.normalize();
      if (i > 0 && side.dot(sides[i - 1]) < 0) {
        side.negate();
      }
      const angle = -sim.twist * Math.min(1, i / (SAMPLES - 1) / held) ** 1.3;
      facing.crossVectors(tangent, side);
      across
        .copy(side)
        .multiplyScalar(Math.cos(angle))
        .addScaledVector(facing, Math.sin(angle));
      facing.crossVectors(tangent, across);
      const p = points[i];
      const v = (1 - i / (SAMPLES - 1)) * repeats;
      for (let c = 0; c < columns; c++) {
        const k = i * columns + c;
        const offset = (BAND_COLUMNS[c] - 0.5) * width;
        const [bendCos, bendSin] = bends[c];
        position.setXYZ(
          k,
          p.x + across.x * offset,
          p.y + across.y * offset,
          p.z + across.z * offset
        );
        normal.setXYZ(
          k,
          facing.x * bendCos + across.x * bendSin,
          facing.y * bendCos + across.y * bendSin,
          facing.z * bendCos + across.z * bendSin
        );
        uv.setXY(k, BAND_COLUMNS[c], v);
      }
    }
    work.end.copy(across);
    position.needsUpdate = true;
    normal.needsUpdate = true;
    uv.needsUpdate = true;

    across
      .copy(work.end)
      .addScaledVector(axis, -work.end.dot(axis))
      .normalize();
    facing.crossVectors(across, axis).normalize();
    work.basis.makeBasis(across, axis, facing);
    clampGroup.quaternion.setFromRotationMatrix(work.basis);
    clampGroup.position.copy(sim.nodes[JOINTS]);
  };
}
