import { Vector3 } from "three";
import { expect, test } from "vitest";
import {
  CARD_TOP,
  cardLayout,
  STRAP_STRETCH,
  VIEW_HEIGHT,
} from "@/components/home/lanyard/layout";
import {
  createSimulation,
  flipSimulation,
  JOINTS,
  PHYSICS_STEP,
  placeReduced,
  placeStartup,
  stepSimulation,
} from "@/components/home/lanyard/simulation";

const camera = new Vector3(0, 0, 30);

function badge(reducedMotion = false) {
  const sim = createSimulation();
  const rest = new Vector3();
  placeStartup(sim, reducedMotion, rest);
  return { sim, rest };
}

test("the entrance and settled poses match the preview projection", () => {
  const { sim, rest } = badge();
  const top = VIEW_HEIGHT / 2 - rest.y - cardLayout.height / 2;
  expect(top).toBeCloseTo(VIEW_HEIGHT * CARD_TOP + STRAP_STRETCH, 5);
  expect(sim.body.position.y).toBeCloseTo(-0.277_209, 5);
  expect(sim.body.quaternion.z).toBeCloseTo(Math.sin(Math.PI / 180), 8);
  expect(badge(true).sim.body.position).toEqual(rest);
});

test.each([30, 60, 120, 144])(
  "the strap stays attached during a drag and release at %i Hz",
  (hz) => {
    const { sim, rest } = badge();
    const anchor = sim.nodes[0].clone();
    const target = new Vector3(0.6, 0.4, 0);
    for (let frame = 1; frame <= hz / 2; frame++) {
      stepSimulation(sim, 1 / hz, target);
    }
    expect(sim.body.position.distanceTo(target)).toBeLessThan(0.001);

    for (let frame = 1; frame <= hz / 2; frame++) {
      stepSimulation(sim, 1 / hz);
    }
    expect(sim.body.position.distanceTo(rest)).toBeLessThan(0.1);
    expect(sim.body.quaternion.length()).toBeCloseTo(1, 8);
    expect(sim.nodes[0]).toEqual(anchor);
    const ring = sim.body.hang
      .clone()
      .applyQuaternion(sim.body.quaternion)
      .add(sim.body.position);
    expect(sim.nodes[JOINTS]).toEqual(ring);
  }
);

test("a fixed-step keyboard flip settles on the back without losing orientation", () => {
  const { sim } = badge();
  flipSimulation(sim, sim.body.position, camera, false);
  for (let step = 1; step <= 1200; step++) {
    stepSimulation(sim, PHYSICS_STEP);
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
