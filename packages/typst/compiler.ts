import {
  CompileFormatEnum,
  createTypstCompiler,
} from "@myriaddreamin/typst.ts/compiler";
import { MemoryAccessModel } from "@myriaddreamin/typst.ts/fs/memory";
import { FetchPackageRegistry } from "@myriaddreamin/typst.ts/fs/package";
import {
  loadFonts,
  withAccessModel,
  withPackageRegistry,
} from "@myriaddreamin/typst.ts/options.init";
import { CJK_FONTS, CORE_FONTS, JAPANESE_FONTS, needsCJKFont } from "./config";
import type { TypstProject } from "./types";

async function getModule() {
  const response = await fetch("/typst/compiler.gz");
  if (!(response.ok && response.body)) {
    throw new Error("Unable to load the Typst compiler");
  }
  const bytes = response.body.pipeThrough(new DecompressionStream("gzip"));
  return new Response(bytes).arrayBuffer();
}

// Typst's default loader passes HTTP error pages to the font parser.
const fetchFont: typeof fetch = async (...args) => {
  const response = await fetch(...args);
  if (!response.ok) {
    throw new Error(`Unable to load Typst font (${response.status})`);
  }
  return response;
};

// Each export runs in a dedicated browser worker, released after the download.
export async function compileTypstProject(
  project: TypstProject
): Promise<Blob> {
  const accessModel = new MemoryAccessModel();
  const compiler = createTypstCompiler();
  const cjkFonts = project.locale === "ja" ? JAPANESE_FONTS : CJK_FONTS;
  const fonts = Object.values(project.files).some(needsCJKFont)
    ? [...CORE_FONTS, ...cjkFonts]
    : CORE_FONTS;

  const [, ...assets] = await Promise.all([
    compiler.init({
      getModule,
      beforeBuild: [
        loadFonts(fonts, { assets: false, fetcher: fetchFont }),
        withAccessModel(accessModel),
        withPackageRegistry(new FetchPackageRegistry(accessModel)),
      ],
    }),
    ...Object.entries(project.assets).map(async ([path, url]) => {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to load Typst asset ${path}`);
      }
      return [path, new Uint8Array(await response.arrayBuffer())] as const;
    }),
  ]);

  for (const [path, content] of Object.entries(project.files)) {
    compiler.addSource(`/${path}`, content);
  }
  for (const [path, content] of assets) {
    compiler.mapShadow(`/${path}`, content);
  }

  const { result, diagnostics } = await compiler.compile({
    mainFilePath: `/${project.mainFile}`,
    format: CompileFormatEnum.pdf,
    diagnostics: "unix",
  });
  if (!result) {
    throw new Error(diagnostics?.join("\n") || "Typst compilation failed.");
  }
  return new Blob([result.slice()], { type: "application/pdf" });
}
