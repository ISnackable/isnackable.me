import { defaults, type Options } from "nosecone";

export { nosecone } from "nosecone";

export const noseconeOptions: Options = {
  ...defaults,
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
};
