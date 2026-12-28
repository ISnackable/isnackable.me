import arcjet, { shield } from "@arcjet/astro";
import cloudflare from "@astrojs/cloudflare";
import { cacheCloudflare } from "@astrojs/cloudflare/cache";
import partytown from "@astrojs/partytown";
import react from "@astrojs/react";
import { apiVersion } from "@repo/cms/api-version.ts";
import { getBaseUrl } from "@repo/config/base-url.ts";
import { defaultLocale } from "@repo/internationalization/locales.ts";
import sanity, { sanityImageService } from "@sanity/astro";
import tailwindcss from "@tailwindcss/vite";
import {
  defineConfig,
  envField,
  fontProviders,
  svgoOptimizer,
} from "astro/config";
import { loadEnv } from "vite";
import { validateBuildEnvironment } from "./build-environment.ts";
import { generatePreviews } from "./scripts/lanyard/generate.mjs";
import { previewInputs } from "./scripts/lanyard/preview-inputs.ts";
import { getMeasurementId } from "./src/lib/telemetry/config.ts";

const env = loadEnv(
  process.env.NODE_ENV ?? "development",
  process.cwd(),
  "PUBLIC_"
);

if (process.env.WORKERS_CI === "1") {
  validateBuildEnvironment({ ...env, ASTRO_KEY: process.env.ASTRO_KEY });
}

export default defineConfig({
  site: getBaseUrl(env.PUBLIC_WEB_URL).href,
  output: "server",
  adapter: cloudflare({ imageService: "custom" }),
  cache: { provider: cacheCloudflare() },
  experimental: { svgOptimizer: svgoOptimizer() },
  env: {
    schema: {
      PUBLIC_SANITY_LIVE_WAIT_FOR_FUNCTION: envField.boolean({
        context: "client",
        access: "public",
        default: false,
      }),
    },
  },
  image: { service: sanityImageService(), domains: ["cdn.sanity.io"] },
  fonts: [
    {
      provider: fontProviders.npm({ remote: false }),
      name: "Geist Variable",
      cssVariable: "--font-geist-sans",
      weights: ["100 900"],
      options: { package: "@fontsource-variable/geist", file: "index.css" },
    },
    {
      provider: fontProviders.npm({ remote: false }),
      name: "Geist Mono Variable",
      cssVariable: "--font-geist-mono",
      weights: ["100 900"],
      fallbacks: ["monospace"],
      options: {
        package: "@fontsource-variable/geist-mono",
        file: "index.css",
      },
    },
  ],
  integrations: [
    {
      name: "lanyard-previews",
      hooks: {
        async "astro:build:start"() {
          // cf build calls Astro directly. Vite needs the manifest before bundling.
          await generatePreviews(await previewInputs(env));
        },
      },
    },
    sanity({
      projectId: env.PUBLIC_SANITY_PROJECT_ID,
      dataset: env.PUBLIC_SANITY_DATASET ?? "production",
      apiVersion,
      useCdn: true,
      stega: { studioUrl: "/studio" },
      studioBasePath: "/studio",
      injectTypes: true,
    }),
    arcjet({
      characteristics: ["ip.src", "userAgent"],
      rules: [shield({ mode: "LIVE" })],
    }),
    react(),
    getMeasurementId(env.PUBLIC_GA_MEASUREMENT_ID) &&
      partytown({ config: { forward: ["gtag"] } }),
  ],
  i18n: {
    defaultLocale,
    locales: [
      {
        path: "en",
        codes: ["en", "en-US", "en-GB", "en-SG", "en-AU", "en-CA"],
      },
      { path: "ja", codes: ["ja", "ja-JP"] },
      {
        path: "zh",
        codes: [
          "zh",
          "zh-CN",
          "zh-SG",
          "zh-TW",
          "zh-HK",
          "zh-MO",
          "zh-Hans",
          "zh-Hant",
        ],
      },
    ],
    routing: "manual",
  },
  session: false,
  prefetch: true,
  server: { port: 3001 },
  vite: {
    plugins: [tailwindcss()],
    environments: {
      ssr: { build: { rolldownOptions: { output: { minify: true } } } },
    },
    // @sanity/astro dedupes these only in dev. Studio and the CMS plugins
    // must share the same React contexts in production builds too.
    resolve: { dedupe: ["react", "react-dom", "sanity", "styled-components"] },
    worker: { format: "es" },
  },
});
