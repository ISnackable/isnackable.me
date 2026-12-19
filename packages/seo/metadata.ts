import { siteConfig } from "@repo/config/site";

interface MetadataIdentity {
  author?: { name: string; url: string };
  description?: string;
  image?: string;
  imageAlt?: string;
  name: string;
  publisher?: string;
  twitterHandle?: string;
}

interface MetadataOptions {
  description?: string;
  image?: string;
  imageAlt?: string;
  site?: MetadataIdentity;
  title: string;
}

const ogLocaleMap: Record<string, string> = {
  en: "en_US",
  ja: "ja_JP",
  zh: "zh_CN",
};

export const openGraphLocale = (locale: string) =>
  ogLocaleMap[locale] || "en_US";

export function createMetadata({
  title,
  description,
  image,
  imageAlt,
  site = { name: siteConfig.applicationName },
}: MetadataOptions) {
  return {
    title: `${title} | ${site.name}`,
    description: description || site.description || "",
    siteName: site.name,
    author: site.author?.name ? site.author : undefined,
    publisher: site.publisher || site.name,
    image: image || site.image,
    imageAlt: (image ? imageAlt : site.imageAlt) || title,
    twitterHandle: site.twitterHandle || undefined,
  };
}
