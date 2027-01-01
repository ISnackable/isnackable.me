import type { SchemaTypeDefinition } from "sanity";

import { moduleSchemas } from "../modules/schema";
import { author } from "./documents/author";
import { legalPage } from "./documents/legal-page";
import { page } from "./documents/page";
import { post } from "./documents/post";
import { project } from "./documents/project";
import { resume } from "./documents/resume";
import { settings } from "./documents/settings";
import { aboutSection } from "./objects/about-section";
import { blockContent } from "./objects/block-content";
import { heroSection } from "./objects/hero-section";
import { projectsSection, writingSection } from "./objects/listing-sections";
import { seo } from "./objects/seo";

/**
 * Schema registry. Order doesn't matter — Sanity wires references up by name.
 * The Studio loads this registry through `sanity.config.ts`.
 * TypeGen uses the output of `sanity schemas extract`.
 */
export const schemaTypes: SchemaTypeDefinition[] = [
  // Documents
  post,
  page,
  project,
  author,
  legalPage,
  settings,
  resume,

  // Objects (embedded, not independently listed)
  seo,
  blockContent,
  heroSection,
  aboutSection,
  projectsSection,
  writingSection,
  ...moduleSchemas,
];
