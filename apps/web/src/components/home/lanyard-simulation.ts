import { MathUtils, Quaternion, Vector3 } from "three";
import {
  LANYARD_ENTRANCE_RISE,
  LANYARD_ENTRANCE_TILT,
} from "./lanyard-preview";

interface CardDimensions {
  hangY: number;
  height: number;
  width: number;
}

export interface PhysicsSettings {
  breeze: number;
  damping: number;
  elasticity: number;
  gravity: number;
  reducedMotion: boolean;
}

interface Body {
  angular: Vector3;
  hang: Vector3;
  inverseInertia: Vector3;
  mass: number;
  position: Vector3;
  previous: Vector3;
  previousQuaternion: Quaternion;
  quaternion: Quaternion;
  velocity: Vector3;
}

interface Simulation {
  anchor: Vector3;
  body: Body;
  calm: number;
  impulses: Float64Array;
  lengths: Float64Array;
  nodes: Vector3[];
  previous: Vector3[];
  rest: number;
  turn: number;
  twist: number;
  twistRaw: number;
  velocities: Vector3[];
}

interface Physics {
  air: number;
  angularDrag: number;
  bandDamping: number;
  breeze: number;
  broadside: number;
  gravity: number;
  hold: number;
  linearDrag: number;
  nodeAir: number;
  nodeDrag: number;
  spinAir: number;
  spring: number;
  stiffness: number;
  twist: number;
  twistDamping: number;
}

export const JOINTS = 4;
const NODE_WEIGHT = 1 / 0.05;
const MAX_STEP = 1 / 960;
export const PHYSICS_STEP = 1 / 120;
const ITERATIONS = 2;
const FLIP_SPIN = 9;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const createPhysics = (s: PhysicsSettings): Physics => {
  const gravityForce = 40 * MathUtils.clamp(s.gravity, 0, 3);
  const weight = Math.max(gravityForce, 20);
  const springy = MathUtils.clamp(s.elasticity, 0, 1);
  const settle = MathUtils.clamp(s.damping, 0, 1);
  return {
    gravity: gravityForce,
    hold: weight * mix(2.2, 5.5, springy),
    stiffness: weight * 10 * JOINTS,
    spring: weight * mix(0.1, 0.4, springy) * JOINTS,
    bandDamping: weight * mix(0.3, 0.08, springy) * JOINTS,
    linearDrag: 0.25 * 16 ** settle,
    angularDrag: 0.5 * 12 ** settle,
    air: 0.15,
    broadside: 0.5,
    spinAir: 0.03,
    nodeDrag: 2,
    nodeAir: 0.2,
    twist: 30,
    twistDamping: 3,
    breeze: s.reducedMotion ? 0 : MathUtils.clamp(s.breeze, 0, 1),
  };
};

export const createSimulation = (): Simulation => {
  const vectors = () => Array.from({ length: JOINTS + 1 }, () => new Vector3());
  return {
    nodes: vectors(),
    previous: vectors(),
    velocities: vectors(),
    lengths: new Float64Array(JOINTS),
    impulses: new Float64Array(JOINTS),
    rest: 1,
    anchor: new Vector3(),
    body: {
      position: new Vector3(),
      previous: new Vector3(),
      velocity: new Vector3(),
      quaternion: new Quaternion(),
      previousQuaternion: new Quaternion(),
      angular: new Vector3(),
      mass: 1,
      inverseInertia: new Vector3(1, 1, 1),
      hang: new Vector3(),
    },
    turn: 0,
    twist: 0,
    twistRaw: 0,
    calm: 0,
  };
};

// Reuse temporary vectors only during synchronous solver calls.
const scratch = {
  a: new Vector3(),
  b: new Vector3(),
  c: new Vector3(),
  d: new Vector3(),
  e: new Vector3(),
  f: new Vector3(),
  g: new Vector3(),
  q: new Quaternion(),
  r: new Quaternion(),
};

const applyInverseInertia = (body: Body, vector: Vector3, out: Vector3) => {
  scratch.r.copy(body.quaternion).invert();
  out.copy(vector).applyQuaternion(scratch.r);
  out.set(
    out.x * body.inverseInertia.x,
    out.y * body.inverseInertia.y,
    out.z * body.inverseInertia.z
  );
  return out.applyQuaternion(body.quaternion);
};

const rotateBody = (q: Quaternion, w: Vector3) => {
  const { x: qx, y: qy, z: qz, w: qw } = q;
  q.x += 0.5 * (w.x * qw + w.y * qz - w.z * qy);
  q.y += 0.5 * (w.y * qw + w.z * qx - w.x * qz);
  q.z += 0.5 * (w.z * qw + w.x * qy - w.y * qx);
  q.w += 0.5 * (-w.x * qx - w.y * qy - w.z * qz);
  q.normalize();
};

const bodyWeight = (body: Body, r: Vector3, normal: Vector3) => {
  const rn = scratch.c.crossVectors(r, normal);
  return 1 / body.mass + rn.dot(applyInverseInertia(body, rn, scratch.d));
};

const pushBody = (body: Body, r: Vector3, impulse: Vector3) => {
  body.position.addScaledVector(impulse, 1 / body.mass);
  rotateBody(
    body.quaternion,
    applyInverseInertia(body, scratch.e.crossVectors(r, impulse), scratch.f)
  );
};

const solveSegment = (
  sim: Simulation,
  i: number,
  h: number,
  physics: Physics
) => {
  const { nodes, body } = sim;
  const a = nodes[i];
  const wa = i === 0 ? 0 : NODE_WEIGHT;
  const last = i === JOINTS - 1;
  const r = scratch.g;
  let b = nodes[i + 1];
  if (last) {
    r.copy(body.hang).applyQuaternion(body.quaternion);
    b = scratch.b.copy(body.position).add(r);
  }
  const delta = scratch.a.subVectors(b, a);
  const length = delta.length();
  const stretch = length - sim.rest;
  if (stretch <= 0 || length < 1e-9) {
    return;
  }
  const normal = delta.divideScalar(length);
  const wb = last ? bodyWeight(body, r, normal) : NODE_WEIGHT;
  const rate = (length - sim.lengths[i]) / h;
  const tension =
    physics.hold * Math.tanh((physics.stiffness * stretch) / physics.hold) +
    physics.spring * stretch +
    physics.bandDamping * Math.max(0, rate);
  const room = tension * h * h - sim.impulses[i];
  if (room <= 0) {
    return;
  }
  const lambda = Math.min(stretch / (wa + wb), room);
  sim.impulses[i] += lambda;
  if (wa) {
    a.addScaledVector(normal, lambda * wa);
  }
  if (last) {
    pushBody(body, r, normal.multiplyScalar(-lambda));
  } else {
    b.addScaledVector(normal, -lambda * wb);
  }
};

export const placeHanging = (
  sim: Simulation,
  layout: CardDimensions,
  intro: boolean
) => {
  const { nodes, previous, velocities, body, anchor } = sim;
  nodes[0].copy(anchor);
  for (let i = 1; i <= JOINTS; i++) {
    nodes[i].copy(nodes[i - 1]);
    if (intro) {
      nodes[i].x += sim.rest;
    } else {
      nodes[i].y -= sim.rest;
    }
  }
  body.quaternion.identity();
  if (intro) {
    body.quaternion.setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
  }
  body.hang.set(0, layout.hangY, 0);
  const offset = scratch.a.copy(body.hang).applyQuaternion(body.quaternion);
  body.position.copy(nodes[JOINTS]).sub(offset);
  body.previous.copy(body.position);
  body.previousQuaternion.copy(body.quaternion);
  body.velocity.set(0, 0, 0);
  body.angular.set(0, 0, 0);
  for (let i = 0; i <= JOINTS; i++) {
    previous[i].copy(nodes[i]);
    velocities[i].set(0, 0, 0);
  }
  sim.lengths.fill(sim.rest);
  sim.turn = 0;
  sim.twist = 0;
  sim.twistRaw = 0;
  sim.calm = 0;
};

export const configureSimulation = (
  sim: Simulation,
  layout: CardDimensions,
  length: number,
  thickness: number
) => {
  sim.rest = length / JOINTS;
  const { width, height } = layout;
  const body = sim.body;
  const depthSquared = thickness * thickness;
  body.mass = 1;
  body.inverseInertia.set(
    12 / (height * height + depthSquared),
    12 / (width * width + depthSquared),
    12 / (width * width + height * height)
  );
  body.hang.set(0, layout.hangY, 0);
};

export const stepSimulation = (
  sim: Simulation,
  dt: number,
  physics: Physics,
  time: number,
  drag?: Vector3
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: Preserve the upstream physics integration order.
) => {
  if (dt <= 0) {
    return;
  }
  const steps = Math.max(1, Math.ceil(dt / MAX_STEP - 1e-6));
  const h = dt / steps;
  const { nodes, previous, velocities, body } = sim;
  const windX =
    physics.breeze *
    (Math.sin(time * 0.53) * 0.7 + Math.sin(time * 1.31 + 1.7) * 0.3) *
    3;
  const windZ = physics.breeze * Math.sin(time * 0.37 + 0.6) * 2;
  const nodeDrag = Math.exp(-physics.nodeDrag * h);
  const linearDrag = Math.exp(-physics.linearDrag * h);
  const angularDrag = Math.exp(-physics.angularDrag * h);

  for (let s = 0; s < steps; s++) {
    for (let i = 1; i < JOINTS; i++) {
      const v = velocities[i];
      v.y -= physics.gravity * h;
      v.x += windX * h;
      v.z += windZ * h;
      previous[i].copy(nodes[i]);
      nodes[i].addScaledVector(v, h);
    }

    body.previous.copy(body.position);
    body.previousQuaternion.copy(body.quaternion);
    const q = body.quaternion;
    const up = scratch.a.set(0, 1, 0).applyQuaternion(q);
    const front = scratch.b.set(-up.x * up.z, -up.y * up.z, 1 - up.z * up.z);
    if (front.lengthSq() > 1e-3) {
      const facing = scratch.d.set(0, 0, 1).applyQuaternion(q);
      const raw = Math.atan2(
        scratch.e.crossVectors(front, facing).dot(up),
        front.dot(facing)
      );
      let turned = raw - sim.twistRaw;
      if (turned > Math.PI) {
        turned -= Math.PI * 2;
      } else if (turned < -Math.PI) {
        turned += Math.PI * 2;
      }
      sim.twist += turned;
      sim.twistRaw = raw;
    }
    const spin = body.angular.dot(up);
    body.angular.addScaledVector(
      up,
      (physics.twist * (sim.turn - sim.twist) - physics.twistDamping * spin) * h
    );
    if (drag) {
      // A critically damped spring follows the pointer while the strap still
      // applies tension and torque. On release the current velocity carries on.
      const rate = 48;
      body.velocity
        .multiplyScalar(Math.max(0, 1 - 2 * rate * h))
        .addScaledVector(
          scratch.c.subVectors(drag, body.position),
          rate * rate * h
        );
    } else {
      body.velocity.y -= physics.gravity * h;
    }
    body.velocity.x += windX * 0.35 * h;
    body.velocity.z += windZ * 0.35 * h;
    body.position.addScaledVector(body.velocity, h);
    rotateBody(body.quaternion, scratch.f.copy(body.angular).multiplyScalar(h));

    sim.impulses.fill(0);
    for (let iteration = 0; iteration < ITERATIONS; iteration++) {
      for (let i = 0; i < JOINTS; i++) {
        solveSegment(sim, i, h, physics);
      }
    }

    for (let i = 1; i < JOINTS; i++) {
      const v = velocities[i]
        .subVectors(nodes[i], previous[i])
        .divideScalar(h)
        .multiplyScalar(nodeDrag);
      v.multiplyScalar(1 / (1 + physics.nodeAir * v.length() * h));
    }
    body.velocity.subVectors(body.position, body.previous).divideScalar(h);
    const dq = scratch.q
      .copy(body.previousQuaternion)
      .invert()
      .premultiply(body.quaternion);
    body.angular
      .set(dq.x, dq.y, dq.z)
      .multiplyScalar((2 / h) * (dq.w < 0 ? -1 : 1));

    const normal = scratch.a.set(0, 0, 1).applyQuaternion(body.quaternion);
    const across = body.velocity.dot(normal);
    const along = scratch.b
      .copy(body.velocity)
      .addScaledVector(normal, -across);
    along.multiplyScalar(1 / (1 + physics.air * along.length() * h));
    body.velocity
      .copy(along)
      .addScaledVector(
        normal,
        across / (1 + physics.broadside * Math.abs(across) * h)
      )
      .multiplyScalar(linearDrag);
    body.angular.multiplyScalar(
      angularDrag / (1 + physics.spinAir * body.angular.length() * h)
    );
    if (body.velocity.lengthSq() > 3600) {
      body.velocity.setLength(60);
    }
    if (body.angular.lengthSq() > 1600) {
      body.angular.setLength(40);
    }

    nodes[JOINTS]
      .copy(body.hang)
      .applyQuaternion(body.quaternion)
      .add(body.position);
    for (let i = 0; i < JOINTS; i++) {
      sim.lengths[i] = nodes[i].distanceTo(nodes[i + 1]);
    }
  }

  let energy = body.velocity.lengthSq() + body.angular.lengthSq() * 0.3;
  for (let i = 1; i < JOINTS; i++) {
    energy += velocities[i].lengthSq() * 0.05;
  }
  sim.calm = energy < 2e-4 ? sim.calm + dt : 0;
};

export const placeStartup = (
  sim: Simulation,
  layout: CardDimensions,
  physics: Physics,
  reducedMotion: boolean,
  restPosition: Vector3
) => {
  placeHanging(sim, layout, false);
  // Resolve the small strap extension before capture, so reduced-motion and
  // static previews use the same final framing as the settled live badge.
  for (let step = 0; step < 180; step++) {
    stepSimulation(sim, PHYSICS_STEP, physics, 0);
  }
  restPosition.copy(sim.body.position);
  if (!reducedMotion) {
    sim.body.position.y += layout.height * LANYARD_ENTRANCE_RISE;
    sim.body.quaternion.setFromAxisAngle(
      scratch.c.set(0, 0, 1),
      LANYARD_ENTRANCE_TILT
    );
    const hang = scratch.a
      .copy(sim.body.hang)
      .applyQuaternion(sim.body.quaternion)
      .add(sim.body.position);
    for (let i = 1; i <= JOINTS; i++) {
      sim.nodes[i].lerpVectors(sim.anchor, hang, i / JOINTS);
    }
  }
  sim.body.previous.copy(sim.body.position);
  sim.body.previousQuaternion.copy(sim.body.quaternion);
  sim.body.velocity.set(0, 0, 0);
  sim.body.angular.set(0, 0, 0);
  for (let i = 0; i <= JOINTS; i++) {
    sim.previous[i].copy(sim.nodes[i]);
    sim.velocities[i].set(0, 0, 0);
  }
  sim.calm = 0;
};

// With reduced motion there is no animation loop. Render a single pose
// for a drag or a flip, and keep the strap attached to the badge.
export const placeReduced = (sim: Simulation, position: Vector3) => {
  const { body } = sim;
  body.position.copy(position);
  body.quaternion.setFromAxisAngle(scratch.a.set(0, 1, 0), sim.turn);
  body.velocity.set(0, 0, 0);
  body.angular.set(0, 0, 0);
  sim.twist = sim.turn;
  sim.twistRaw = sim.turn;
  const hang = scratch.b.copy(body.hang).add(body.position);
  for (let i = 1; i <= JOINTS; i++) {
    sim.nodes[i].lerpVectors(sim.anchor, hang, i / JOINTS);
    sim.velocities[i].set(0, 0, 0);
  }
};

export const flipSimulation = (
  sim: Simulation,
  point: Vector3,
  camera: Vector3,
  reducedMotion: boolean
) => {
  const body = sim.body;
  const up = scratch.a.set(0, 1, 0).applyQuaternion(body.quaternion);
  let direction = sim.turn > 0 ? -1 : 1;
  if (sim.turn === 0) {
    const away = scratch.c.subVectors(point, camera).normalize();
    direction =
      scratch.b.subVectors(point, body.position).cross(away).dot(up) < 0
        ? -1
        : 1;
  }
  sim.turn = sim.turn === 0 ? Math.PI * direction : 0;
  if (!reducedMotion) {
    body.angular.addScaledVector(up, FLIP_SPIN * direction);
  }
};
