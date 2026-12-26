/// <reference types="vitest/config" />

import path from "node:path";
import react from "@astrojs/react";
import { apiVersion } from "@repo/cms/api-version.ts";
import sanity, { sanityImageService } from "@sanity/astro";
import { getViteConfig } from "astro/config";

export default getViteConfig(
  {
    oxc: { jsx: { runtime: "automatic" } },
    test: {
      environment: "node",
      env: {
        PUBLIC_SANITY_PROJECT_ID: "example",
        PUBLIC_SANITY_DATASET: "production",
      },
      include: ["__tests__/**/*.test.ts"],
    },
    resolve: {
      alias: {
        "@sentry/browser": path.resolve(
          import.meta.dirname,
          "../../packages/observability/node_modules/@sentry/browser"
        ),
        "@": path.resolve(import.meta.dirname, "./src"),
        "@repo": path.resolve(import.meta.dirname, "../../packages"),
      },
    },
  },
  {
    configFile: false,
    site: "https://example.com",
    root: import.meta.dirname,
    image: { service: sanityImageService(), domains: ["cdn.sanity.io"] },
    integrations: [
      sanity({
        projectId: "example",
        dataset: "production",
        useCdn: true,
        apiVersion,
      }),
      react(),
    ],
  }
);
