import { socialImageUrl } from "@repo/cms/content/images";
import { resolveSiteSettings } from "@repo/cms/content/site";
import { contentText } from "@repo/cms/content/text";
import { getTranslationLinks } from "@repo/cms/content/translations";
import { getPost } from "@repo/cms/data/blog";
import { getLegalPage } from "@repo/cms/data/legal";
import { getPage } from "@repo/cms/data/pages";
import { getProject } from "@repo/cms/data/projects";
import { getResume, getResumeLanguages } from "@repo/cms/data/resume";
import { getSettings } from "@repo/cms/data/settings";
import type {
  RESUME_CARD_QUERY_RESULT,
  SETTINGS_QUERY_RESULT,
} from "@repo/cms/sanity.types";
import {
  contentPath,
  localizedPath,
  openGraphImageSuffix,
  routes,
} from "@repo/config/routes";
import {
  getPortfolioDictionary,
  type PortfolioDictionary,
} from "@repo/internationalization/dictionaries";
import {
  defaultLocale,
  isLocale,
  type Locale,
  locales,
} from "@repo/internationalization/locales";
import { createMetadata, openGraphLocale } from "@/server/seo/metadata";
import { type CollectionRoute, collectionHref } from "../../lib/pagination";
import { siteUrl } from "../../lib/site-url";

type SectionRoute = CollectionRoute | { kind: "home" };

export type SeoRoute =
  | SectionRoute
  | { kind: "resume" }
  | { kind: "post" | "project" | "legal"; slug: string };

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
    getPage(kind, locale, "published"),
    getPortfolioDictionary(locale),
  ]);
  const suffix = routes[kind];
  const sectionPath = localizedPath(locale, suffix);
  const path =
    route.kind === "home" ? sectionPath : collectionHref(locale, route);
  const seo = document?.seo;
  const filtered = route.kind === "blog" && Boolean(route.q || route.tag);
  return {
    title: seo?.title || document?.title || dictionary.web[kind].meta.title,
    description: seo?.description || document?.description,
    image: socialImageUrl(seo?.image),
    imageAlt: seo?.image?.alt,
    noIndex: filtered || seo?.noIndex,
    path,
    // Localized collections can have different page counts and search results.
    languages: path === sectionPath ? sectionLinks(suffix) : {},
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
    getResume(locale, "published"),
    getResumeLanguages(),
    getPortfolioDictionary(locale),
  ]);
  if (!profile?.firstName || !profile.lastName) {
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

const detailReaders = {
  legal: { collection: "legal", read: getLegalPage },
  post: { collection: "blog", read: getPost },
  project: { collection: "projects", read: getProject },
} as const;

async function getEntryMetadata(
  route: Extract<SeoRoute, { slug: string }>,
  locale: Locale
) {
  const { collection, read } = detailReaders[route.kind];
  const { slug } = route;
  const [document, dictionary] = await Promise.all([
    read(slug, locale, "published"),
    getPortfolioDictionary(locale),
  ]);
  if (!document) {
    return null;
  }
  const description =
    "summary" in document ? document.summary : document.description;
  const image = "image" in document.seo ? document.seo.image : null;
  const content: SeoContent = {
    title:
      document.seo.title || document.title || dictionary.web.content.untitled,
    description: document.seo.description || description,
    noIndex: document.seo.noIndex,
    image: socialImageUrl(image),
    imageAlt: image?.alt,
    publishedTime: "date" in document ? document.date : undefined,
    path: contentPath(locale, collection, slug),
    languages: getTranslationLinks(
      collection,
      { locale, slug },
      document.translations
    ),
  };
  return buildMetadata(route, locale, content, seoSite(document.settings));
}

function seoSite(document: SETTINGS_QUERY_RESULT) {
  return {
    ...resolveSiteSettings(document),
    imageAlt: contentText(document?.ogImage?.alt),
  };
}

export async function getSeoSite() {
  return seoSite(await getSettings("published"));
}

export async function createWebMetadata(route: SeoRoute, locale: Locale) {
  if ("slug" in route) {
    return getEntryMetadata(route, locale);
  }
  const [content, site] = await Promise.all([
    route.kind === "resume"
      ? getResumeSeo(locale)
      : getSectionSeo(route, locale),
    getSeoSite(),
  ]);
  return content && buildMetadata(route, locale, content, site);
}

function buildMetadata(
  route: SeoRoute,
  locale: Locale,
  content: SeoContent,
  site: ReturnType<typeof seoSite>
) {
  const url = new URL(content.path, siteUrl);
  const canonical = url.href;
  const fallback = content.languages[defaultLocale];
  const image = content.image;
  const homepageArtwork = route.kind === "home" && site.image;
  return {
    ...createMetadata({
      title: contentText(content.title),
      description: contentText(content.description),
      image:
        image ||
        homepageArtwork ||
        `${url.origin}${url.pathname}${openGraphImageSuffix}`,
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
