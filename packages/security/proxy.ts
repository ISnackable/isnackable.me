import { defaults, type Options } from "nosecone";

export { nosecone, type Options as NoseconeOptions } from "nosecone";

export const noseconeOptions: Options = {
  ...defaults,
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
};
