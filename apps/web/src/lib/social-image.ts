import { contentText } from "@repo/cms/content/text";
import {
  getPortfolioDictionary,
  type Locale,
} from "@repo/internationalization";
import { defaultLocale } from "@repo/internationalization/locales";
import type { SocialCard } from "@/server/social-card";
import { getSeoContent, getSeoSite, type SeoRoute } from "./metadata";
import { siteUrl } from "./site-url";

function shorten(value: string | null | undefined, maxLength: number) {
  const characters = Array.from(contentText(value).replace(/\s+/g, " "));
  return characters.length <= maxLength
    ? characters.join("")
    : `${characters
        .slice(0, maxLength - 1)
        .join("")
        .trimEnd()}…`;
}

export async function renderSocialCard(card: SocialCard, locale: Locale) {
  const { renderCard } = await import("@/server/render-card");
  return new Response(await renderCard(card, locale), {
    headers: {
      "Content-Type": "image/png",
    },
  });
}

export async function socialImage(route: SeoRoute, locale: Locale) {
  const [content, site] = await Promise.all([
    getSeoContent(route, locale),
    getSeoSite(),
  ]);
  if (!content) {
    return new Response(null, { status: 404 });
  }

  const language = content.locale ?? locale;
  const { web } = await getPortfolioDictionary(language);
  const label = web.social[route.kind];
  const title = shorten(
    route.kind === "home" ? site.name : content.cardTitle || content.title,
    104
  );
  // The global site description is not localized. Keep untranslated bios off
  // article cards when a language has no published summary.
  const description = shorten(
    content.description ||
      (route.kind === "home" && language === defaultLocale
        ? site.description
        : ""),
    140
  );
  const brand = shorten(site.name === title ? "" : site.name, 44);
  const host = siteUrl.hostname;
  return renderSocialCard({ brand, description, host, label, title }, language);
}
