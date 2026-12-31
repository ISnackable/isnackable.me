import { afterAll } from "vitest";
import { builtinEnvironments } from "vitest/runtime";

// Keep Vite in SSR mode for .astro imports while exercising real DOM events.
const environment = await builtinEnvironments.jsdom.setup(globalThis, {});

afterAll(() => environment.teardown(globalThis));
