import { spawnSync } from "node:child_process";

export const hostname = "127.0.0.1";

export const webPort = 3101;

export const webOrigin = `http://${hostname}:${webPort}`;

// Only the test build needs the local origin and live invalidation mode.
if (import.meta.main) {
  const build = spawnSync("pnpm", ["build"], {
    env: {
      ...process.env,
      PUBLIC_WEB_URL: webOrigin,
      PUBLIC_SANITY_LIVE_WAIT_FOR_FUNCTION: "true",
    },
    stdio: "inherit",
  });

  if (build.error) {
    throw build.error;
  }

  process.exitCode = build.status ?? 1;
}
