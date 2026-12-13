import type { ResumeData } from "@repo/cms";
import { compileTypstProject } from "@repo/typst/compiler";
import { stegaClean } from "@sanity/client/stega";
import { generateTypstProject } from "./generate-typst-project";

interface ExportRequest {
  locale: string;
  placeholderName: string;
  url: string;
}

self.onmessage = async ({ data }: MessageEvent<ExportRequest>) => {
  try {
    const response = await fetch(data.url, {
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      throw new Error("Unable to load résumé");
    }
    const profile: ResumeData = await response.json();
    const project = generateTypstProject(
      stegaClean(profile),
      data.locale,
      data.placeholderName
    );
    const pdf = await compileTypstProject(project);
    self.postMessage({ filename: project.filename, pdf });
  } catch (error) {
    console.error("Failed to export résumé", error);
    self.postMessage(null);
  }
};
