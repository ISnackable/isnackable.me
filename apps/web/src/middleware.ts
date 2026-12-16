import { defineMiddleware } from "astro:middleware";
import { isDraftMode, withSanity } from "@repo/cms/live";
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
import { cacheReaderResponse, readerPages } from "@/server/reader-cache";
import { getReaderLayout } from "@/server/reader-layout";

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
    routePattern === "/api/draft-mode/enable" ||
    routePattern === "/api/draft-mode/disable" ||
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
  const socialImage =
    (isLocale(first) || first === "files-static") &&
    routePattern.endsWith("/opengraph-image");
  const headers = files ? filesSecurityHeaders(pathname) : securityHeaders;
  async function protect() {
    if (filesApi) {
      if (pathname === "/api/files/archive" && request.method === "POST") {
        return;
      }
      return await secure(filesApiBots, request);
    }
    if (read && socialImage) {
      return await secure(null, request);
    }
    return await secure(files ? linkPreviewBots : publicContentBots, request);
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
    if (publicRoute.test(pathname)) {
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
    if (context.params.locale && !isLocale(context.params.locale)) {
      return context.rewrite("/404");
    }
    const prefix = context.originPathname.split("/")[1];
    const locale = isLocale(prefix) ? prefix : defaultLocale;
    if (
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
    return withSanity(cookies, async () => {
      context.locals.locale = locale;
      context.locals.draft = isDraftMode();
      // Start shared reads alongside route data. Layout awaits them before streaming.
      if (read && readerPages.has(routePattern)) {
        context.locals.readerLayout = getReaderLayout(locale);
      }
      context.locals.dictionary = await getPortfolioDictionary(locale);
      return next();
    });
  }

  const response = (await protect()) ?? (await route());
  if (
    readerPages.has(routePattern) &&
    !context.locals.draft &&
    response.headers.get("Content-Type")?.startsWith("text/html")
  ) {
    response.headers.set("Content-Security-Policy-Report-Only", readerPolicy);
  }
  cacheReaderResponse(context, response);
  headers.forEach((value, key) => {
    if (!response.headers.has(key)) {
      response.headers.set(key, value);
    }
  });
  return response;
});
