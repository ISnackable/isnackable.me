import { resume } from "@repo/cms";
import { urlFor } from "@repo/cms/content/images";
import { routing } from "@repo/internationalization";
import { stegaClean } from "@sanity/client/stega";
import type { Metadata } from "next";
import { draftMode } from "next/headers";
import { notFound } from "next/navigation";
import { getPortfolioLocale } from "@/i18n/locale";
import { createWebMetadata } from "@/lib/metadata";
import { resumePdfHref } from "@/lib/routes";
import { StandardResume } from "./components/standard-resume";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export const generateMetadata = async (): Promise<Metadata> =>
  createWebMetadata({ kind: "resume" }, await getPortfolioLocale());

const ResumePage = async () => {
  const locale = await getPortfolioLocale();

  const [profile, { isEnabled: isPreview }] = await Promise.all([
    resume.get(locale),
    draftMode(),
  ]);

  if (!(profile?._id && profile.firstName && profile.lastName)) {
    notFound();
  }

  const photo = profile.profilePhoto;
  const photoUrl = photo?.asset?.url
    ? urlFor(
        photo.asset._id
          ? {
              ...stegaClean(photo),
              asset: { _ref: stegaClean(photo.asset._id) },
            }
          : stegaClean(photo.asset.url)
      )
        .width(336)
        .height(336)
        .fit("crop")
        .auto("format")
        .url()
    : null;
  const pdfHref = resumePdfHref(
    locale,
    isPreview ? { preview: true } : { revision: profile._updatedAt }
  );

  return (
    <StandardResume pdfHref={pdfHref} photoUrl={photoUrl} profile={profile} />
  );
};

export default ResumePage;
