import {
  defineBlueprint,
  defineDocumentFunction,
  defineSyncTagInvalidateFunction,
  type BlueprintFunctionResourceEventResourceDataset,
} from "@sanity/blueprints";

import { sanityEnvSchema } from "./env";

const { PUBLIC_SANITY_PROJECT_ID: projectId, PUBLIC_SANITY_DATASET: dataset } =
  sanityEnvSchema.parse(process.env);
const resource: BlueprintFunctionResourceEventResourceDataset = {
  type: "dataset",
  id: `${projectId}.${dataset}`,
};

export default defineBlueprint({
  resources: [
    defineSyncTagInvalidateFunction({
      name: "invalidate-sync-tags",
      src: "./functions/invalidate-sync-tags",
      timeout: 90,
      event: { resource },
    }),
    defineDocumentFunction({
      name: "auto-tag",
      src: "./functions/auto-tag",
      memory: 2,
      timeout: 30,
      event: {
        resource,
        on: ["create", "update"],
        filter:
          "_type in ['post', 'project'] && (delta::changedAny((title, description, summary, content)) || (delta::operation() == 'create' && (defined(title) || defined(description) || defined(summary) || defined(content))))",
        projection: "{_id, _rev, _type}",
      },
    }),
  ],
});
