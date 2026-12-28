import { defineCliConfig } from "sanity/cli";

export default defineCliConfig({
  api: {
    projectId: process.env.PUBLIC_SANITY_PROJECT_ID,
    dataset: process.env.PUBLIC_SANITY_DATASET,
  },
  typegen: {
    path: ["./queries/**/*.ts", "./schemas/utils/**/*.ts"],
    generates: "./sanity.types.ts",
  },
});
