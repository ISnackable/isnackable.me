import { defineQuery } from "groq";
import { getPublishedId, type ValidationContext } from "sanity";
import { apiVersion } from "../../api-version";

export const LOCALIZED_IDENTITY_CONFLICT_QUERY = defineQuery(`
  count(*[
    _type == $type && language == $language &&
    ($type == "resume" || route == $route) &&
    !(_id in [$published, $draft]) && !(_id in path("versions.**"))
  ])
`);

/** One résumé per language and one page per route and language. */
export async function validateLocalizedIdentity(context: ValidationContext) {
  const { document, getClient } = context;
  if (!document?._id || typeof document.language !== "string") {
    return true;
  }
  const resume = document._type === "resume";
  if (!resume && typeof document.route !== "string") {
    return true;
  }
  const published = getPublishedId(document._id);
  const count = await getClient({ apiVersion })
    .withConfig({ perspective: "raw", useCdn: false })
    .fetch<number>(LOCALIZED_IDENTITY_CONFLICT_QUERY, {
      type: document._type,
      published,
      draft: `drafts.${published}`,
      route: resume ? null : document.route,
      language: document.language,
    });
  if (!count) {
    return true;
  }
  const conflict = resume
    ? "A résumé already exists for this language."
    : "A page already exists for this route and language.";
  return `${conflict} Link the existing document through Translations → Manage Translations.`;
}
