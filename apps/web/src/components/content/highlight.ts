import { refractorGroq } from "@sanity/prism-groq";
import { toHtml } from "hast-util-to-html";
import { refractor } from "refractor";
import batch from "refractor/batch";
import docker from "refractor/docker";
import nginx from "refractor/nginx";
import tsx from "refractor/tsx";

// Register Studio's languages once. Reloading Prism dependencies between
// Worker requests can remove a previously loaded grammar from the registry.
refractor.register(batch);
refractor.register(docker);
refractor.register(nginx);
refractor.register(tsx);
refractor.register(refractorGroq);
refractor.alias({ batch: "batchfile", go: "golang", sql: "mysql" });

export function highlight(code: string, language: string) {
  const grammar = refractor.registered(language) ? language : "text";
  return toHtml(refractor.highlight(code, grammar));
}
