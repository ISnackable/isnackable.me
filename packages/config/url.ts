import { siteConfig } from "./site";

export function filesHref(locale: string) {
  return `/${locale}${siteConfig.files.path}`;
}
