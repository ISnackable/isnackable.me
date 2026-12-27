import { apiVersion } from "@repo/cms/api-version";
import { portraitUrl } from "@repo/cms/content/images";
import { PAGE_QUERY } from "@repo/cms/queries/pages";
import { locales } from "@repo/internationalization/locales";
import { createClient } from "@sanity/client";
import { lanyardPreviewKey } from "../../src/components/home/lanyard/preview-key";
import { lanyardDictionary } from "../../src/components/home/lanyard/profile";

export { locales } from "@repo/internationalization/locales";

export {
  LANYARD_HERO_FOV,
  LANYARD_PREVIEW_SIZES,
  LANYARD_PREVIEW_VERSION,
} from "../../src/components/home/lanyard/preview";

export async function previewInputs(
  messages: Record<string, { placeholderName: string; flipBack: string }>
) {
  const client = createClient({
    projectId: process.env.PUBLIC_SANITY_PROJECT_ID ?? "",
    dataset: process.env.PUBLIC_SANITY_DATASET ?? "production",
    apiVersion,
    perspective: "published",
    useCdn: false,
    stega: false,
  });
  const signal = AbortSignal.timeout(30_000);
  const results = await Promise.all(
    locales.map(async (locale) => {
      const page = await client.fetch(
        PAGE_QUERY,
        { route: "home", locale },
        { signal }
      );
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
      const portrait = portraitUrl(badge.portrait);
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
