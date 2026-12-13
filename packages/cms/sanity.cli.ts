import { defineCliConfig } from "sanity/cli";

export default defineCliConfig({
  api: {
    projectId: process.env.PUBLIC_SANITY_PROJECT_ID,
    dataset: process.env.PUBLIC_SANITY_DATASET,
  },
  typegen: {
    path: ["./**/*.{ts,tsx}", "../../apps/web/src/**/*.{ts,tsx}"],
    generates: "./sanity.types.ts",
  },
});
