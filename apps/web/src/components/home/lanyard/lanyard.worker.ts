import type { LanyardCommand, LanyardEvent } from "./protocol";
import { createLanyardRenderer } from "./renderer";

// Each mount owns a dedicated worker. Terminating it releases the entire scene.
let dispatch: ReturnType<typeof createLanyardRenderer> | undefined;
const emit = (event: LanyardEvent) => postMessage(event);

addEventListener("message", ({ data }: MessageEvent<LanyardCommand>) => {
  try {
    if (data.type === "init") {
      dispatch = createLanyardRenderer(data, emit);
    } else {
      dispatch?.(data);
    }
  } catch (error) {
    emit({ type: "error", message: String(error) });
  }
});
