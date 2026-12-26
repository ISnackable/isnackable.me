import { Vector3 } from "three";
import { expect, test } from "vitest";
import {
  configureSimulation,
  createPhysics,
  createSimulation,
  flipSimulation,
  JOINTS,
  PHYSICS_STEP,
  placeReduced,
  placeStartup,
  stepSimulation,
} from "@/components/home/lanyard-simulation";

const card = { width: 1.611_940_3, height: 2.25, hangY: 1.165 };
const camera = new Vector3(0, 0, 30);

function badge(reducedMotion = false) {
  const physics = createPhysics({
    gravity: 1,
    damping: 0.5,
    elasticity: 0.5,
    breeze: 0,
    reducedMotion,
  });
  const sim = createSimulation();
  const rest = new Vector3();
  sim.anchor.set(0, 3, 0);
  configureSimulation(sim, card, 2, 0.032);
  placeStartup(sim, card, physics, reducedMotion, rest);
  return { sim, physics, rest };
}

test("the entrance and settled poses retain the original preview framing", () => {
  const { sim, rest } = badge();
  expect(rest.y).toBeCloseTo(-0.216_037, 5);
  expect(sim.body.position.y).toBeCloseTo(-0.126_037, 5);
  expect(sim.body.quaternion.z).toBeCloseTo(Math.sin(Math.PI / 180), 8);
  expect(badge(true).sim.body.position).toEqual(rest);
});

test.each([30, 60, 120, 144])(
  "the strap stays attached during a drag and release at %i Hz",
  (hz) => {
    const { sim, physics, rest } = badge();
    const target = new Vector3(0.6, 0.4, 0);
    for (let frame = 1; frame <= hz / 2; frame++) {
      stepSimulation(sim, 1 / hz, physics, frame / hz, target);
    }
    expect(sim.body.position.distanceTo(target)).toBeLessThan(0.001);

    for (let frame = 1; frame <= hz / 2; frame++) {
      stepSimulation(sim, 1 / hz, physics, 0.5 + frame / hz);
    }
    expect(sim.body.position.distanceTo(rest)).toBeLessThan(0.1);
    expect(sim.body.quaternion.length()).toBeCloseTo(1, 8);
    expect(sim.nodes[0]).toEqual(sim.anchor);
    const ring = sim.body.hang
      .clone()
      .applyQuaternion(sim.body.quaternion)
      .add(sim.body.position);
    expect(sim.nodes[JOINTS]).toEqual(ring);
  }
);

test("a fixed-step keyboard flip settles on the back without losing orientation", () => {
  const { sim, physics } = badge();
  flipSimulation(sim, sim.body.position, camera, false);
  for (let step = 1; step <= 1200; step++) {
    stepSimulation(sim, PHYSICS_STEP, physics, step * PHYSICS_STEP);
  }
  expect(sim.calm).toBeGreaterThan(1.2);
  expect(sim.twist).toBeCloseTo(Math.PI, 3);
  flipSimulation(sim, sim.body.position, camera, false);
  expect(sim.turn).toBe(0);
});

test("reduced motion flips and releases the badge with no residual spin", () => {
  const { sim, rest } = badge(true);
  const target = new Vector3(0.6, 0.4, 0);
  placeReduced(sim, target);
  expect(sim.body.position).toEqual(target);
  flipSimulation(sim, target, camera, true);
  placeReduced(sim, rest);
  expect(sim.body.position).toEqual(rest);
  expect(sim.body.quaternion.y).toBeCloseTo(1);
  const ring = rest.clone().add(sim.body.hang);
  expect(sim.nodes[JOINTS].distanceTo(ring)).toBeCloseTo(0, 12);
  expect(sim.body.angular.lengthSq()).toBe(0);
  expect(sim.body.velocity.lengthSq()).toBe(0);
});
