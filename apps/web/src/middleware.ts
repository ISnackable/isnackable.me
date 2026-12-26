import { defineMiddleware } from "astro:middleware";
import { withSanity } from "@repo/cms/live";
import { previewPrefix } from "@repo/config/routes";
import { filesSecurityHeaders } from "@repo/files/server/security-headers";
import { getPortfolioDictionary } from "@repo/internationalization";
import {
  defaultLocale,
  isLocale,
  resolveLocale,
} from "@repo/internationalization/locales";
import {
  filesApiBots,
  linkPreviewBots,
  publicContentBots,
} from "@repo/security/bots";
import { nosecone, noseconeOptions } from "@repo/security/proxy";
import { readerPolicy } from "@repo/security/reader";
import { secure } from "@/lib/secure";
import { renderPreview } from "@/server/preview";
import { cacheReaderResponse, readerPages } from "@/server/reader-cache";

const securityHeaders = nosecone(noseconeOptions);
const trailingSlash = /\/+$/;
const publicRoute = /^\/(?:$|(?:blog|projects|legal|resume|files)(?:\/|$))/;

export const onRequest = defineMiddleware(async (context, next) => {
  const { request, cookies, url, routePattern } = context;
  const { pathname, search } = url;
  const [, first, second] = pathname.split("/");
  const filesApi = first === "api" && second === "files";
  if (first === "studio") {
    const response = await next();
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }
  if (
    routePattern === "/robots.txt" ||
    routePattern === "/sitemap.xml" ||
    routePattern.startsWith("/_server-islands/") ||
    routePattern === "/api/sanity/revalidate"
  ) {
    return next();
  }

  const files =
    filesApi ||
    first === "files" ||
    first === "files-static" ||
    (isLocale(first) && second === "files");
  const read = request.method === "GET" || request.method === "HEAD";
  const previewRoute = first === "preview";
  const previewControl =
    routePattern === `${previewPrefix}/enable` ||
    routePattern === `${previewPrefix}/disable` ||
    routePattern === `${previewPrefix}/perspective`;
  const socialImage =
    (isLocale(first) || first === "files-static") &&
    routePattern.endsWith("/opengraph-image");
  const headers = files ? filesSecurityHeaders(pathname) : securityHeaders;
  async function protect() {
    if (filesApi) {
      return await secure(filesApiBots, request);
    }
    if (read && socialImage) {
      return await secure(null, request);
    }
    return await secure(files ? linkPreviewBots : publicContentBots, request);
  }

  function redirectToLocale(encodedPath: string) {
    const stored = cookies.get("locale")?.value;
    const language = isLocale(stored)
      ? stored
      : resolveLocale(context.preferredLocale ?? defaultLocale);
    const redirect = context.redirect(
      `/${language}${pathname === "/" ? "" : encodedPath}${search}`,
      307
    );
    redirect.headers.set("Vary", "Accept-Language, Cookie");
    return redirect;
  }

  function route() {
    // Astro decodes the URL before routing. Preserve literal percent signs
    // and other escaped characters in slugs and OneDrive names on redirects.
    const { pathname: encodedPath } = new URL(request.url);
    if (encodedPath.length > 1 && encodedPath.endsWith("/")) {
      return context.redirect(
        url.origin + encodedPath.replace(trailingSlash, "") + search,
        308
      );
    }
    if (previewRoute) {
      return renderPreview(context, next, encodedPath);
    }
    if (publicRoute.test(pathname)) {
      return redirectToLocale(encodedPath);
    }
    if (context.params.locale && !isLocale(context.params.locale)) {
      return context.rewrite("/404");
    }
    const prefix = context.originPathname.split("/")[1];
    const locale = isLocale(prefix) ? prefix : defaultLocale;
    if (
      files &&
      isLocale(first) &&
      cookies.get("locale")?.value !== locale &&
      read &&
      !socialImage
    ) {
      cookies.set("locale", locale, {
        path: "/",
        sameSite: "lax",
        maxAge: 31_536_000,
      });
    }
    return withSanity(
      undefined,
      async () => {
        context.locals.locale = locale;
        context.locals.dictionary = await getPortfolioDictionary(locale);
        return next();
      },
      (page, tags) => cacheReaderResponse(context, page, tags)
    );
  }

  // A missing preview document rewrites to the error page inside the existing Sanity context.
  const previewError = context.locals.preview && routePattern === "/404";
  const response =
    previewControl || previewError
      ? await next()
      : ((await protect()) ?? (await route()));
  if (previewRoute || context.locals.preview) {
    context.cache.set(false);
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    response.headers.set("Referrer-Policy", "no-referrer");
  } else if (
    readerPages.has(routePattern) &&
    response.headers.get("Content-Type")?.startsWith("text/html")
  ) {
    response.headers.set("Content-Security-Policy-Report-Only", readerPolicy);
  }
  headers.forEach((value, key) => {
    if (!response.headers.has(key)) {
      response.headers.set(key, value);
    }
  });
  return response;
});
