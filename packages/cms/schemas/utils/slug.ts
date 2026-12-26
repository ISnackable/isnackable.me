import { type ContentCollection, isContentSlug } from "@repo/config/routes";
import type { SlugValidationContext } from "@sanity/types";
import { defineQuery } from "groq";
import { getPublishedId, type SlugRule } from "sanity";
import { apiVersion } from "../../api-version";
import { defaultLocaleId } from "../../studio/localization";

export function validateContentSlug(collection: ContentCollection) {
  return (rule: SlugRule) =>
    rule
      .required()
      .custom(
        (value) =>
          isContentSlug(collection, value?.current) ||
          "Choose a slug that does not conflict with a reserved URL."
      );
}

export const SLUG_CONFLICT_QUERY = defineQuery(`
  count(*[
    _type == $type && slug.current == $slug &&
    !(_id in [$draft, $published]) && !(_id in path("versions.**")) &&
    (language == $language || ($type == "legalPage" && $language == $defaultLocale && !defined(language)))
  ])
`);

/** Check both draft and published siblings in this language, excluding our own edits. */
export async function isUniqueSlug(
  slug: string,
  { document, getClient }: SlugValidationContext
): Promise<boolean> {
  if (!document?._id) {
    return true;
  }
  const published = getPublishedId(document._id);
  const count = await getClient({ apiVersion })
    .withConfig({ perspective: "raw", useCdn: false })
    .fetch<number>(SLUG_CONFLICT_QUERY, {
      type: document._type,
      draft: `drafts.${published}`,
      published,
      language: document.language ?? defaultLocaleId,
      defaultLocale: defaultLocaleId,
      slug,
    });
  return count === 0;
}
