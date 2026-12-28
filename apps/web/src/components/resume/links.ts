import type { ResumeData } from "@repo/cms/data/resume";
import type { Locale } from "@repo/internationalization/locales";
import { stegaClean } from "@sanity/client/stega";

export function websiteUrl(value?: string | null) {
  const url = value && URL.parse(stegaClean(value));
  if (!url || url.username || url.password) {
    return null;
  }
  return url.protocol === "https:" || url.protocol === "http:"
    ? url.href
    : null;
}

const sanityPdf =
  /^https:\/\/cdn\.sanity\.io\/files\/[a-z0-9-]+\/[\w~-]+\/[\w-]+\.pdf$/;

export function resumeDownload(file: ResumeData["pdf"], locale: Locale) {
  const pdf = stegaClean(file);
  if (
    pdf?.mimeType !== "application/pdf" ||
    !pdf.url ||
    !sanityPdf.test(pdf.url)
  ) {
    return null;
  }
  const name = `resume-${locale}.pdf`;
  // The Sanity CDN sets Content-Disposition for a cross-origin download.
  return { name, href: `${pdf.url}?dl=${name}` };
}
