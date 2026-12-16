import { blog, legal, pages, projects, resume, settings } from "@repo/cms";
import { httpsUrl, resolveSiteSettings } from "@repo/cms/content/site";
import { contentText } from "@repo/cms/content/text";
import { getTranslationLinks } from "@repo/cms/content/translations";
import type { RESUME_CARD_QUERY_RESULT } from "@repo/cms/sanity.types";
import { contentPath, localizedPath, routes } from "@repo/config/routes";
import {
  getPortfolioDictionary,
  type PortfolioDictionary,
} from "@repo/internationalization";
import {
  defaultLocale,
  isLocale,
  type Locale,
  locales,
} from "@repo/internationalization/locales";
import { createMetadata, openGraphLocale } from "@repo/seo/metadata";
import { type CollectionRoute, collectionHref } from "./pagination";
import { siteUrl } from "./site-url";

type SectionRoute = CollectionRoute | { kind: "home" };

export type SeoRoute =
  | SectionRoute
  | { kind: "resume" }
  | { kind: "post" | "project" | "legal"; slug: string };

const publishedSeo = { perspective: "published", stega: false } as const;

interface SeoContent {
  description?: string | null;
  image?: string | null;
  imageAlt?: string | null;
  languages: Record<string, string>;
  noIndex?: boolean;
  path: string;
  publishedTime?: string | null;
  title: string;
}

function sectionLinks(path: string) {
  return Object.fromEntries(
    locales.map((locale) => [locale, localizedPath(locale, path)])
  );
}

async function getSectionSeo(
  route: SectionRoute,
  locale: Locale
): Promise<SeoContent> {
  const { kind } = route;
  const [document, dictionary] = await Promise.all([
    pages.get(kind, locale, publishedSeo),
    getPortfolioDictionary(locale),
  ]);
  const suffix = kind === "home" ? "" : routes[kind];
  const path =
    route.kind === "home"
      ? localizedPath(locale, "")
      : collectionHref(locale, route);
  const filtered = route.kind === "blog" && Boolean(route.q || route.tag);
  return {
    title:
      document?.seo?.title ||
      document?.title ||
      dictionary.web[kind].meta.title,
    description: document?.seo?.description || document?.description,
    image: document?.seo?.image?.asset?.url,
    imageAlt: document?.seo?.image?.alt,
    noIndex: filtered || document?.seo?.noIndex,
    path,
    // Localized collections can have different page counts and search results.
    languages:
      path === localizedPath(locale, suffix) ? sectionLinks(suffix) : {},
  };
}

export function resumeText(
  profile: NonNullable<RESUME_CARD_QUERY_RESULT>,
  copy: PortfolioDictionary["web"]["resume"]["meta"]
) {
  const name = [profile.firstName, profile.lastName].join(" ");
  return {
    title: copy.title.replace("{name}", name),
    description:
      profile.headerQuote || copy.description.replace("{name}", name),
  };
}

async function getResumeSeo(locale: Locale): Promise<SeoContent | null> {
  const [profile, languages, dictionary] = await Promise.all([
    resume.get(locale, publishedSeo),
    resume.getLanguages(publishedSeo),
    getPortfolioDictionary(locale),
  ]);
  if (!(profile?.firstName && profile.lastName)) {
    return null;
  }
  const path = localizedPath(locale, routes.resume);
  return {
    ...resumeText(profile, dictionary.web.resume.meta),
    path,
    languages: {
      ...Object.fromEntries(
        languages
          .map(({ language }) => language)
          .filter(isLocale)
          .map((language) => [language, localizedPath(language, routes.resume)])
      ),
      [locale]: path,
    },
  };
}

async function getLegalSeo(
  locale: Locale,
  slug: string
): Promise<SeoContent | null> {
  const [document, dictionary] = await Promise.all([
    legal.getPost(slug, locale, publishedSeo),
    getPortfolioDictionary(locale),
  ]);
  if (!document) {
    return null;
  }
  return {
    title:
      document.seo?.title || document.title || dictionary.web.content.untitled,
    description: document.seo?.description || document.description,
    image: document.seo?.image?.asset?.url,
    imageAlt: document.seo?.image?.alt,
    noIndex: document.seo?.noIndex,
    path: contentPath(locale, "legal", slug),
    languages: getTranslationLinks(
      "legal",
      { locale, slug },
      document.translations
    ),
  };
}

async function getEntrySeo(
  kind: "post" | "project",
  locale: Locale,
  slug: string
): Promise<SeoContent | null> {
  const collection = kind === "post" ? "blog" : "projects";
  const [document, dictionary] = await Promise.all([
    (kind === "post" ? blog : projects).getPost(slug, locale, publishedSeo),
    getPortfolioDictionary(locale),
  ]);
  if (!document) {
    return null;
  }
  const description =
    "summary" in document ? document.summary : document.description;
  return {
    title:
      document.seo?.title || document.title || dictionary.web.content.untitled,
    description: document.seo?.description || description,
    noIndex: document.seo?.noIndex,
    publishedTime: document.date,
    path: contentPath(locale, collection, slug),
    languages: getTranslationLinks(
      collection,
      { locale, slug },
      document.translations
    ),
  };
}

function getSeoContent(route: SeoRoute, locale: Locale) {
  switch (route.kind) {
    case "blog":
    case "home":
    case "projects":
      return getSectionSeo(route, locale);
    case "resume":
      return getResumeSeo(locale);
    case "legal":
      return getLegalSeo(locale, route.slug);
    default:
      return getEntrySeo(route.kind, locale, route.slug);
  }
}

export async function getSeoSite() {
  const document = await settings.get(publishedSeo);
  return {
    ...resolveSiteSettings(document),
    imageAlt: contentText(document?.ogImage?.alt),
  };
}

export async function createWebMetadata(route: SeoRoute, locale: Locale) {
  const [content, site] = await Promise.all([
    getSeoContent(route, locale),
    getSeoSite(),
  ]);
  if (!content) {
    return null;
  }

  const url = new URL(content.path, siteUrl);
  const canonical = url.href;
  const fallback = content.languages[defaultLocale];
  const image = httpsUrl(content.image);
  const homepageArtwork = route.kind === "home" && site.image;
  return {
    ...createMetadata({
      title: contentText(content.title),
      description: contentText(content.description),
      image:
        image ||
        homepageArtwork ||
        `${url.origin}${url.pathname}/opengraph-image`,
      imageAlt: image
        ? contentText(content.imageAlt)
        : (homepageArtwork && site.imageAlt) || undefined,
      site,
    }),
    canonical,
    languages: {
      ...content.languages,
      ...(fallback && { "x-default": fallback }),
    },
    locale: openGraphLocale(locale),
    alternateLocales: locales
      .filter((language) => language !== locale && content.languages[language])
      .map(openGraphLocale),
    type: route.kind === "post" ? "article" : "website",
    publishedTime: route.kind === "post" ? content.publishedTime : undefined,
    noIndex: content.noIndex,
  };
}
