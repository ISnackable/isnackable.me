import { resume } from "@repo/cms";
import { getPortfolioDictionary } from "@repo/internationalization/dictionaries";
import { log } from "@repo/observability/log";
import { secure } from "@repo/security";
import { compileTypstProject } from "@repo/typst/server";
import type { CompiledTypstDocument, TypstProject } from "@repo/typst/types";
import { draftMode } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import { resumePdfHref } from "@/lib/routes";
import { generateTypstProject } from "../lib/generate-typst-project";

interface ResumePdfRouteProps {
  readonly params: Promise<{
    locale: string;
  }>;
}

const noStore = { "Cache-Control": "private, no-store" };

/**
 * On-demand server-side PDF compilation.
 *
 * The resume page renders with standard React for instant load. The Typst
 * PDF is only compiled when the user clicks "Download PDF", keeping the
 * heavy WASM compilation off the critical rendering path.
 */
export async function GET(
  request: NextRequest,
  { params }: ResumePdfRouteProps
) {
  const denied = await secure([], request, { requestsPerMinute: 10 });
  if (denied) {
    return denied;
  }

  const { locale } = await params;
  const isPreview = request.nextUrl.searchParams.get("preview") === "1";
  if (isPreview && !(await draftMode()).isEnabled) {
    return new NextResponse("Preview not found", {
      status: 404,
      headers: noStore,
    });
  }

  const profile = await resume.get(
    locale,
    isPreview ? { stega: false } : { perspective: "published", stega: false }
  );
  if (!(profile?._id && profile.firstName && profile.lastName)) {
    return new NextResponse("Resume not found", {
      status: 404,
      headers: noStore,
    });
  }

  if (!isPreview) {
    const currentUrl = new URL(
      resumePdfHref(locale, { revision: profile._updatedAt }),
      request.url
    );
    if (request.nextUrl.search !== currentUrl.search) {
      return NextResponse.redirect(currentUrl, {
        headers: noStore,
        status: 307,
      });
    }
  }

  const dictionary = await getPortfolioDictionary(locale);
  let project: TypstProject;
  try {
    project = generateTypstProject(
      profile,
      locale,
      dictionary.web.resume.placeholderName
    );
  } catch {
    return new NextResponse("Failed to generate resume document", {
      status: 500,
    });
  }

  let artifact: CompiledTypstDocument;
  try {
    artifact = await compileTypstProject(project);
  } catch (error) {
    log.error("Failed to compile résumé PDF", { error, locale });
    return new NextResponse("Failed to compile PDF", { status: 500 });
  }

  const pdfBytes = Buffer.from(artifact.pdfArtifactBase64, "base64");

  return new NextResponse(pdfBytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${project.filename}"`,
      "Cache-Control":
        isPreview || !profile._updatedAt
          ? noStore["Cache-Control"]
          : "public, max-age=3600, s-maxage=86400",
    },
  });
}
