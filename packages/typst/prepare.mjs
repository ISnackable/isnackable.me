import { mkdir, readFile, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";

// Cloudflare limits each static asset to 25 MiB. The compiler is ~28 MiB.
const compiler = new URL(
  import.meta.resolve("@myriaddreamin/typst-ts-web-compiler/wasm")
);
const output = new URL("../../apps/web/public/typst/", import.meta.url);
await mkdir(output, { recursive: true });
await writeFile(
  new URL("compiler.gz", output),
  gzipSync(await readFile(compiler))
);
