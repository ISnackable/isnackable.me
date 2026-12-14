import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { gzipSync } from "node:zlib";
import { compileTypstProject } from "@repo/typst/compiler";
import { CJK_FONTS, CORE_FONTS, JAPANESE_FONTS } from "@repo/typst/config";
import { afterEach, expect, test, vi } from "vitest";

const requireTypst = createRequire(
  new URL("../../../packages/typst/package.json", import.meta.url)
);
const wasmPath = requireTypst.resolve(
  "@myriaddreamin/typst-ts-web-compiler/wasm"
);

const compressedWasm = readFile(wasmPath).then((bytes) => gzipSync(bytes));

function mockRequests(fontStatus = 200) {
  const fetch = vi.fn(async (url: string) =>
    url === "/typst/compiler.gz"
      ? new Response(await compressedWasm)
      : new Response(null, { status: fontStatus })
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const project = (text: string, locale: string) => ({
  assets: {},
  files: { "main.typ": `// ${text}\n#rect(width: 8pt, height: 8pt)` },
  locale,
  mainFile: "main.typ",
  filename: "resume.pdf",
});

test.each([
  ["en", "Resume", []],
  ["ja", "履歴書", JAPANESE_FONTS],
  ["zh", "简历", CJK_FONTS],
] as const)(
  "a browser worker compiles a %s PDF with only the required fonts",
  async (locale, text, expectedFonts) => {
    const fetch = mockRequests();
    const document = await compileTypstProject(project(text, locale));
    expect(document.type).toBe("application/pdf");
    expect(await document.slice(0, 5).text()).toBe("%PDF-");
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "/typst/compiler.gz",
      ...CORE_FONTS,
      ...expectedFonts,
    ]);
  }
);

test("a failed font request prevents exporting a PDF with missing text", async () => {
  mockRequests(503);
  await expect(compileTypstProject(project("履歴書", "ja"))).rejects.toThrow(
    "Unable to load Typst font (503)"
  );
});
