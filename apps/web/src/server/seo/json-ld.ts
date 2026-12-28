import type { Thing, WithContext } from "schema-dts";

export interface JsonLdProps {
  code: WithContext<Thing>;
}

export const escapeJsonForHtml = (json: string): string =>
  json
    .replaceAll("<", String.raw`\u003c`)
    .replaceAll(">", String.raw`\u003e`)
    .replaceAll("&", String.raw`\u0026`)
    .replaceAll("\u2028", String.raw`\u2028`)
    .replaceAll("\u2029", String.raw`\u2029`);
