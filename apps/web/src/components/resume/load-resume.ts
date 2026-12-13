import { resume } from "@repo/cms";
import { resumePdfHref } from "@/lib/routes";

interface ResumeRequest {
  download: boolean;
  draft: boolean;
  locale: string;
  url: URL;
}

export async function loadResume({
  download,
  draft,
  locale,
  url,
}: ResumeRequest) {
  const preview = download ? url.searchParams.get("preview") === "1" : draft;
  if (preview && !draft) {
    return null;
  }

  // Only the explicit preview URL may use the editor's selected perspective.
  const profile = await resume.get(
    locale,
    preview ? { stega: !download } : { perspective: "published", stega: false }
  );
  if (!(profile?._id && profile.firstName && profile.lastName)) {
    return null;
  }

  return {
    profile,
    pdfHref: resumePdfHref(
      locale,
      preview ? { preview: true } : { revision: profile._updatedAt }
    ),
  };
}
