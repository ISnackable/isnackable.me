import { apiVersion } from "@repo/cms/api-version";
import { portraitUrl } from "@repo/cms/content/images";
import { PAGE_QUERY } from "@repo/cms/queries/pages";
import { getPortfolioDictionary } from "@repo/internationalization/dictionaries";
import { locales } from "@repo/internationalization/locales";
import { createClient } from "@sanity/client";
import { lanyardPreviewKey } from "../../src/components/home/lanyard/preview-key";
import { lanyardDictionary } from "../../src/components/home/lanyard/profile";

// Astro closes the config loader before build hooks run. Resolve the lazy
// dictionary imports here while leaving all network access to the build.
const badgeLocales = await Promise.all(
  locales.map(async (locale) => {
    const { web } = await getPortfolioDictionary(locale);
    return { locale, ...web.home.lanyard };
  })
);

/** Match published reader content without credentials or the Sanity CDN. */
export async function previewInputs(env: Record<string, string>) {
  if (!env.PUBLIC_SANITY_PROJECT_ID) {
    return [];
  }
  const client = createClient({
    projectId: env.PUBLIC_SANITY_PROJECT_ID,
    dataset: env.PUBLIC_SANITY_DATASET ?? "production",
    apiVersion,
    perspective: "published",
    useCdn: false,
    stega: false,
  });
  const signal = AbortSignal.timeout(30_000);
  const results = await Promise.all(
    badgeLocales.map(async ({ locale, placeholderName, flipBack }) => {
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
      const dictionary = lanyardDictionary(badge, placeholderName, flipBack);
      const portrait = portraitUrl(badge.portrait, client);
      return {
        key: lanyardPreviewKey(dictionary, portrait),
        locale,
        portrait,
        dictionary,
      };
    })
  );
  return results.filter((result) => result !== null);
}
