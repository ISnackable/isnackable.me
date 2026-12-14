import { urlFor } from "@repo/cms/content/images";
import type { HeroSectionContent } from "@repo/cms/content/pages";
import { httpsUrl } from "@repo/cms/content/site";
import { PAGE_QUERY } from "@repo/cms/queries/pages";
import { locales } from "@repo/internationalization/locales";
import { createClient } from "@sanity/client";
import { lanyardDictionary } from "../src/components/home/lanyard-profile";
import { lanyardPreviewKey } from "../src/lib/lanyard-preview-key";

export { locales } from "@repo/internationalization/locales";

export {
  LANYARD_HERO_FOV,
  LANYARD_PREVIEW_SIZES,
  LANYARD_PREVIEW_VERSION,
} from "../src/components/home/lanyard-preview";

export async function previewInputs(
  messages: Record<string, { placeholderName: string; flipBack: string }>
) {
  const client = createClient({
    projectId: process.env.PUBLIC_SANITY_PROJECT_ID ?? "",
    dataset: process.env.PUBLIC_SANITY_DATASET ?? "",
    apiVersion: "2026-06-21",
    token: process.env.SANITY_API_READ_TOKEN || undefined,
    perspective: "published",
    useCdn: false,
    stega: false,
  });
  const signal = AbortSignal.timeout(30_000);
  const results = await Promise.all(
    locales.map(async (locale) => {
      const page = await client.fetch<{
        sections?: HeroSectionContent[];
      } | null>(PAGE_QUERY, { route: "home", locale }, { signal });
      const badge = page?.sections?.find(
        (section) => section._type === "heroSection"
      )?.badge;
      if (!badge) {
        return null;
      }
      const dictionary = lanyardDictionary(
        badge,
        messages[locale].placeholderName,
        messages[locale].flipBack
      );
      const portrait = badge.portrait?.asset?.url
        ? httpsUrl(
            urlFor(badge.portrait).width(512).height(512).fit("crop").url()
          )
        : "";
      return {
        key: lanyardPreviewKey(dictionary, portrait),
        locale,
        portrait,
        dictionary,
      };
    })
  );
  return {
    inputs: results.filter((result) => result !== null),
  };
}
