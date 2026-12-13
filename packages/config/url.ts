import { siteConfig } from "./site";

const HTTP_PROTOCOL = /^https?:\/\//;

export function filesHref(locale: string) {
  return `/${locale}${siteConfig.files.path}`;
}

export const getBaseUrl = (publicUrl: string | undefined): URL => {
  if (!publicUrl) {
    return new URL("http://localhost:3001");
  }

  return new URL(
    HTTP_PROTOCOL.test(publicUrl) ? publicUrl : `https://${publicUrl}`
  );
};
