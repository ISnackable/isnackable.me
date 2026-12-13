import { Resvg } from "@cf-wasm/resvg/workerd";
import { satori } from "@cf-wasm/satori/workerd";
import { contentText } from "@repo/cms/content/text";
import type { Locale } from "@repo/internationalization/locales";
import { Grid, socialCardSize } from "@repo/seo/social-card/grid";
import type { ComponentProps } from "react";

import { getSeoContent, getSeoSite, type SeoRoute } from "./metadata";
import { siteUrl } from "./site-url";
import { getSocialFonts } from "./social-fonts";

const labels = {
  en: {
    home: "Portfolio",
    blog: "Writing",
    post: "Article",
    projects: "Projects",
    project: "Project",
    resume: "Résumé",
    legal: "Legal",
  },
  ja: {
    home: "ポートフォリオ",
    blog: "ブログ",
    post: "記事",
    projects: "プロジェクト",
    project: "プロジェクト",
    resume: "履歴書",
    legal: "法的情報",
  },
  zh: {
    home: "个人作品集",
    blog: "博客",
    post: "文章",
    projects: "项目",
    project: "项目",
    resume: "简历",
    legal: "法律信息",
  },
} satisfies Record<Locale, Record<SeoRoute["kind"], string>>;

function shorten(value: string | null | undefined, maxLength: number) {
  const characters = Array.from(contentText(value).replace(/\s+/g, " "));
  return characters.length <= maxLength
    ? characters.join("")
    : `${characters
        .slice(0, maxLength - 1)
        .join("")
        .trimEnd()}…`;
}

export async function renderSocialCard(
  card: ComponentProps<typeof Grid>,
  locale: Locale
) {
  const fonts = await getSocialFonts(Object.values(card).join(" "), locale);
  const svg = await satori(<Grid {...card} />, { ...socialCardSize, fonts });
  const renderer = await Resvg.async(svg);
  try {
    const image = renderer.render();
    try {
      return new Response(new Uint8Array(image.asPng()), {
        headers: {
          "Content-Type": "image/png",
          "Cache-Control":
            "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
        },
      });
    } finally {
      image.free();
    }
  } finally {
    renderer.free();
  }
}

export async function socialImage(route: SeoRoute, locale: Locale) {
  const [content, site] = await Promise.all([
    getSeoContent(route, locale),
    getSeoSite(),
  ]);
  if (!content) {
    return new Response(null, { status: 404 });
  }

  const label = labels[locale][route.kind];
  const title = shorten(route.kind === "home" ? site.name : content.title, 104);
  const description = shorten(content.description || site.description, 140);
  const brand = shorten(site.name === title ? "" : site.name, 44);
  const host = siteUrl.hostname;
  return renderSocialCard({ brand, description, host, label, title }, locale);
}
