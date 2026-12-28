import {
  defineBlueprint,
  defineDocumentFunction,
  defineSyncTagInvalidateFunction,
} from "@sanity/blueprints";

const projectId = process.env.PUBLIC_SANITY_PROJECT_ID;
if (!projectId) {
  throw new Error("Set PUBLIC_SANITY_PROJECT_ID before loading the Blueprint");
}

export default defineBlueprint({
  resources: [
    defineSyncTagInvalidateFunction({
      name: "invalidate-sync-tags",
      src: "./functions/invalidate-sync-tags",
      timeout: 90,
      event: { resource: { type: "dataset", id: `${projectId}.production` } },
    }),
    defineDocumentFunction({
      name: "auto-tag",
      src: "./functions/auto-tag",
      memory: 2,
      timeout: 30,
      event: {
        on: ["create", "update"],
        filter:
          "_type in ['post', 'project'] && (delta::changedAny((title, description, summary, content)) || (delta::operation() == 'create' && (defined(title) || defined(description) || defined(summary) || defined(content))))",
        projection: "{_id, _rev, _type}",
      },
    }),
  ],
});
