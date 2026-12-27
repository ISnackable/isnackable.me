import { MathUtils, Raycaster, Vector2, Vector3 } from "three";
import { cardLayout as layout } from "./geometry";
import type { LanyardPointer } from "./protocol";
import type { createBadgeScene } from "./scene";

const tapSlopPixels = 6;
const tapDurationMs = 450;

interface Press {
  offset: Vector3;
  point: Vector3;
  pointerId: number;
  time: number;
  x: number;
  y: number;
}

interface PointerActions {
  onCursor: (cursor: string) => void;
  onDragChange: () => void;
  onTap: (point: Vector3) => void;
}

/** Hit-test against the visible mesh. Tap thresholds use screen pixels, drag targets use world coordinates. */
export function createBadgePointer(
  {
    camera,
    cardGroup,
    hitTargets,
  }: Pick<
    ReturnType<typeof createBadgeScene>,
    "camera" | "cardGroup" | "hitTargets"
  >,
  cardPosition: Vector3,
  { onCursor, onDragChange, onTap }: PointerActions
) {
  let press: Press | null = null;
  let drag: Vector3 | undefined;
  const raycaster = new Raycaster();
  const pointer = new Vector2();

  const toPointer = (event: LanyardPointer) => {
    pointer.set(event.x, event.y);
    raycaster.setFromCamera(pointer, camera);
  };

  const pickCard = () => {
    cardGroup.updateMatrixWorld();
    const hits = raycaster.intersectObjects(hitTargets, false);
    return hits[0] || null;
  };

  let cursor = "";
  const setCursor = (value: string) => {
    if (cursor !== value) {
      cursor = value;
      onCursor(value);
    }
  };

  const cancelPress = () => {
    press = null;
    setCursor("");
    if (drag) {
      drag = undefined;
      onDragChange();
    }
  };

  const onPointerDown = (event: LanyardPointer) => {
    // A second finger belongs to a browser gesture, not a pending card tap.
    if (!event.isPrimary) {
      cancelPress();
      return;
    }
    if (event.button > 0) {
      return;
    }
    toPointer(event);
    const hit = pickCard();
    if (!hit) {
      return;
    }
    press = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: event.time,
      point: hit.point,
      offset: cardPosition.clone().sub(hit.point),
    };
  };

  const onPointerMove = (event: LanyardPointer) => {
    if (press && press.pointerId === event.pointerId) {
      if (
        !drag &&
        Math.hypot(event.clientX - press.x, event.clientY - press.y) <=
          tapSlopPixels
      ) {
        return;
      }
      // Follow the grabbed point on a camera-parallel plane and bound the
      // center so a pointer outside the canvas cannot throw the badge away.
      toPointer(event);
      const { ray } = raycaster;
      drag ??= new Vector3();
      ray.at((press.point.z - ray.origin.z) / ray.direction.z, drag);
      drag.add(press.offset);
      const halfHeight =
        camera.position.z * Math.tan((camera.fov * Math.PI) / 360);
      const limitX = Math.max(0, halfHeight * camera.aspect - layout.width / 2);
      const limitY = Math.max(0, halfHeight - layout.height / 2);
      drag.x = MathUtils.clamp(drag.x, -limitX, limitX);
      drag.y = MathUtils.clamp(drag.y, -limitY, limitY);
      setCursor("grabbing");
      onDragChange();
      return;
    }
    if (event.pointerType === "touch") {
      return;
    }
    toPointer(event);
    setCursor(pickCard() ? "pointer" : "");
  };

  const onPointerUp = (event: LanyardPointer) => {
    if (drag) {
      cancelPress();
      return;
    }
    const currentPress = press;
    press = null;
    if (!currentPress || currentPress.pointerId !== event.pointerId) {
      return;
    }
    if (event.time - currentPress.time >= tapDurationMs) {
      return;
    }
    if (
      Math.hypot(
        event.clientX - currentPress.x,
        event.clientY - currentPress.y
      ) > tapSlopPixels
    ) {
      return;
    }
    toPointer(event);
    if (!pickCard()) {
      return;
    }
    onTap(currentPress.point);
  };

  return {
    get dragTarget() {
      return drag;
    },
    get pressed() {
      return press !== null;
    },
    cancel: cancelPress,
    handle(event: LanyardPointer) {
      switch (event.type) {
        case "pointerdown":
          onPointerDown(event);
          break;
        case "pointermove":
          onPointerMove(event);
          break;
        case "pointerup":
          onPointerUp(event);
          break;
        default:
          cancelPress();
      }
    },
  };
}
