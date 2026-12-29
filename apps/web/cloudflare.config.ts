import { defineConfig } from "cf/config";

// The Astro adapter supplies the server entrypoint, ASSETS binding and Workers Cache.
export default defineConfig({
  worker: {
    name: "isnackable",
    compatibilityDate: "2026-12-01",
    compatibilityFlags: ["nodejs_compat"],

    workersDev: false,
    previewUrls: false,

    assets: { htmlHandling: "none" },

    observability: {
      enabled: true,
      logs: { enabled: true, invocationLogs: false },
      // Studio callbacks and OneDrive paths can contain private information.
      traces: { enabled: false },
      issues: { enabled: false },
    },
  },
});
