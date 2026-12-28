import { fileURLToPath } from "node:url";
import { build, type Plugin } from "vite";

/** Bundle an isolated browser entry for Playwright without writing any site assets. */
export async function bundleBrowser(entry: string, plugins: Plugin[] = []) {
  const result = await build({
    root: fileURLToPath(new URL("../", import.meta.url)),
    configFile: false,
    envDir: false,
    publicDir: false,
    logLevel: "warn",
    resolve: { tsconfigPaths: true },
    plugins,
    build: {
      rolldownOptions: { input: entry, output: { format: "iife" } },
      target: "es2022",
      write: false,
    },
  });
  const bundle = Array.isArray(result) ? result[0] : result;
  if (!("output" in bundle)) {
    throw new Error(`Expected an in-memory bundle for ${entry}`);
  }
  const styles = bundle.output.find(
    (file) => file.type === "asset" && file.fileName.endsWith(".css")
  );
  return {
    script: bundle.output[0].code,
    css: styles?.type === "asset" ? Buffer.from(styles.source).toString() : "",
  };
}
