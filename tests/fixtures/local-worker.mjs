import { readFile } from "node:fs/promises";
import path from "node:path";
import { readBuildOutput } from "@cloudflare/build-output-utils";
import { Miniflare } from "miniflare";
import { hostname as host } from "./browser-servers.mjs";

// Isolated instances can count outbound requests without sharing traffic with the browser server.
export async function createWorker({ outbound, bindings = {}, port = 0 }) {
  const { workers } = await readBuildOutput("apps/web");
  const { config, assetsDir, bundleDir } = workers.default;
  // Cloudflare resolves module names and formats. Miniflare also needs their bytes.
  const { mainModule, modules } = config.manifest;
  const loadedModules = await Promise.all(
    Object.entries(modules).map(async ([name, { type }]) => [
      name,
      { type, contents: await readFile(path.join(bundleDir, name)) },
    ])
  );
  return new Miniflare({
    host,
    port,
    workers: [
      {
        config: {
          ...config,
          manifest: {
            mainModule,
            modulesRoot: bundleDir,
            modules: Object.fromEntries(loadedModules),
          },
          assets: {
            ...config.assets,
            directory: assetsDir,
            hasUserWorker: true,
          },
          env: {
            ...config.env,
            ...Object.fromEntries(
              Object.entries(bindings).map(([key, value]) => [
                key,
                { type: "text", value },
              ])
            ),
          },
        },
        dev: { outboundService: { type: "fetcher", handler: outbound } },
      },
    ],
  });
}
