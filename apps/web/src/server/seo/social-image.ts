import { contentText } from "@repo/cms/content/text";
import {
  getEntryCard,
  getPageCard,
  getResumeCard,
} from "@repo/cms/data/social";
import {
  getPortfolioDictionary,
  type PortfolioDictionary,
} from "@repo/internationalization/dictionaries";
import { defaultLocale, type Locale } from "@repo/internationalization/locales";
import type { SocialCard } from "@/server/seo/social-card";
import { siteUrl } from "../../lib/site-url";
import { getSeoSite, resumeText, type SeoRoute } from "./page-metadata";

function shorten(value: string | null | undefined, maxLength: number) {
  const characters = Array.from(contentText(value).replaceAll(/\s+/g, " "));
  return characters.length <= maxLength
    ? characters.join("")
    : `${characters
        .slice(0, maxLength - 1)
        .join("")
        .trimEnd()}…`;
}

export async function renderSocialCard(card: SocialCard, locale: Locale) {
  const { renderCard } = await import("@/server/seo/render-card");
  return new Response(await renderCard(card, locale), {
    headers: {
      "Content-Type": "image/png",
    },
  });
}

async function getCardText(
  route: SeoRoute,
  locale: Locale,
  web: PortfolioDictionary["web"]
) {
  if (route.kind === "resume") {
    const profile = await getResumeCard(locale);
    return profile ? resumeText(profile, web.resume.meta) : null;
  }
  if ("slug" in route) {
    const entry = await getEntryCard(route.kind, route.slug, locale);
    if (!entry) {
      return null;
    }
    // Article and project artwork uses the visible heading in its own language.
    const title =
      route.kind === "legal"
        ? entry.seo.title || entry.title
        : entry.title || entry.seo.title;
    return {
      title: title || web.content.untitled,
      description: entry.seo.description,
    };
  }
  const page = await getPageCard(route.kind, locale);
  return {
    title: page?.title || web[route.kind].meta.title,
    description: page?.description,
  };
}

export async function socialImage(route: SeoRoute, locale: Locale) {
  const { web } = await getPortfolioDictionary(locale);
  const [content, site] = await Promise.all([
    getCardText(route, locale, web),
    getSeoSite(),
  ]);
  if (!content) {
    return new Response(null, { status: 404 });
  }

  const label = web.social[route.kind];
  const title = shorten(route.kind === "home" ? site.name : content.title, 104);
  // The global site description is not localized. Keep untranslated bios off
  // article cards when a language has no published summary.
  const description = shorten(
    content.description ||
      (route.kind === "home" && locale === defaultLocale
        ? site.description
        : ""),
    140
  );
  const brand = shorten(site.name === title ? "" : site.name, 44);
  const host = siteUrl.hostname;
  return renderSocialCard({ brand, description, host, label, title }, locale);
}
