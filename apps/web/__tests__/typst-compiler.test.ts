import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { gzipSync } from "node:zlib";
import { compileTypstProject } from "@repo/typst/compiler";
import { CJK_FONTS, CORE_FONTS } from "@repo/typst/config";
import { afterEach, expect, test, vi } from "vitest";

const requireTypst = createRequire(
  new URL("../../../packages/typst/package.json", import.meta.url)
);
const wasmPath = requireTypst.resolve(
  "@myriaddreamin/typst-ts-web-compiler/wasm"
);

afterEach(() => {
  vi.unstubAllGlobals();
});

const project = (text: string) => ({
  assets: {},
  files: { "main.typ": `// ${text}\n#rect(width: 8pt, height: 8pt)` },
  mainFile: "main.typ",
  filename: "resume.pdf",
});

test.each(["Resume", "履歴書 简历"])(
  "a browser worker can compile a PDF for %s with the compressed local compiler",
  async (text) => {
    const fetch = vi.fn(async (url: string) =>
      url === "/typst/compiler.gz"
        ? new Response(gzipSync(await readFile(wasmPath)))
        : new Response()
    );
    vi.stubGlobal("fetch", fetch);
    const document = await compileTypstProject(project(text));
    expect(document.type).toBe("application/pdf");
    expect(await document.slice(0, 5).text()).toBe("%PDF-");
    expect(fetch).toHaveBeenCalledWith(CORE_FONTS[0]);
    expect(fetch.mock.calls.some(([url]) => CJK_FONTS.includes(url))).toBe(
      text !== "Resume"
    );
  }
);
