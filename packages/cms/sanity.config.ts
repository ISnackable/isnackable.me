import { siteConfig } from "@repo/config/site";
import { codeInput } from "@sanity/code-input";
import { colorInput } from "@sanity/color-input";
import { documentInternationalization } from "@sanity/document-internationalization";
import { visionTool } from "@sanity/vision";
import { defineConfig } from "sanity";
import { presentationTool } from "sanity/presentation";
import { structureTool } from "sanity/structure";
import { unsplashImageAsset } from "sanity-plugin-asset-source-unsplash";
import { media } from "sanity-plugin-media";
import { apiVersion } from "./api-version";
import { getSanityConfig } from "./config";
import { schemaTypes } from "./schemas/index";
import {
  SafeStudioField,
  SafeStudioInput,
  SafeStudioItem,
} from "./studio/components/safe-form-components";
import { i18nLocales, localizedSchemaTypes } from "./studio/localization";
import { previewUrl, resolve } from "./studio/presentation";
import { pageSingletons, structure } from "./studio/structure";

// The Studio build exposes these two public values to the client.
const { PUBLIC_SANITY_PROJECT_ID: projectId, PUBLIC_SANITY_DATASET: dataset } =
  getSanityConfig();

export default defineConfig({
  name: "default",
  title: siteConfig.studio.title,

  projectId,
  dataset,
  apiVersion,

  plugins: [
    structureTool({ structure }),
    documentInternationalization({
      apiVersion,
      supportedLanguages: i18nLocales,
      schemaTypes: [...localizedSchemaTypes],
      allowCreateMetaDoc: true,
      addTemplates: false,
    }),
    presentationTool({ resolve, previewUrl }),
    visionTool({ defaultApiVersion: apiVersion }),
    codeInput(),
    colorInput(),
    media(),
    unsplashImageAsset(),
  ],

  schema: { types: schemaTypes },

  form: {
    components: {
      input: SafeStudioInput,
      field: SafeStudioField,
      item: SafeStudioItem,
    },
  },

  document: {
    singletons: ["settings", ...pageSingletons],
    actions: (prev, context) =>
      context.singleton === "settings"
        ? prev.filter((action) => action.action !== "delete")
        : prev,
  },
});
