import { defineMiddleware } from "astro:middleware";
import { withSanity } from "@repo/cms/server/fetch";
import { previewPrefix } from "@repo/config/routes";
import { filesSecurityHeaders } from "@repo/files/server/security-headers";
import { getPortfolioDictionary } from "@repo/internationalization/dictionaries";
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
import { nosecone, noseconeOptions } from "@repo/security/headers";
import { readerPolicy } from "@repo/security/reader";
import type { APIContext, MiddlewareNext } from "astro";
import { renderPreview } from "@/server/preview";
import { protectRequest } from "@/server/protection";
import { cacheReaderResponse, readerPages } from "@/server/reader-cache";

const readerHeaders = nosecone(noseconeOptions);
const trailingSlash = /\/+$/;
const unlocalizedRoute =
  /^\/(?:$|(?:blog|projects|legal|resume|files)(?:\/|$))/;
const standaloneRoutes = new Set([
  "/robots.txt",
  "/sitemap.xml",
  "/api/sanity/revalidate",
]);
const previewControls = new Set([
  `${previewPrefix}/enable`,
  `${previewPrefix}/disable`,
  `${previewPrefix}/perspective`,
]);

/** Classify the original URL once, before Astro can rewrite it to another route. */
function classifyRequest({ request, url, routePattern }: APIContext) {
  const [, root, section] = url.pathname.split("/");
  const localized = isLocale(root);
  const filesApi = root === "api" && section === "files";
  const files =
    filesApi ||
    root === "files" ||
    root === "files-static" ||
    (localized && section === "files");
  const read = request.method === "GET" || request.method === "HEAD";
  const shareImage =
    (localized || root === "files-static") &&
    routePattern.endsWith("/opengraph-image");
  return {
    files,
    filesApi,
    headers: files ? filesSecurityHeaders(url.pathname) : readerHeaders,
    readerPage: readerPages.has(routePattern),
    studio: root === "studio",
    preview: root === "preview",
    publicShareImage: read && shareImage,
    rememberFilesLocale: files && localized && read && !shareImage,
  };
}

type RequestRoute = ReturnType<typeof classifyRequest>;

function allowedBots(route: RequestRoute) {
  if (route.filesApi) {
    return filesApiBots;
  }
  if (route.publicShareImage) {
    return null;
  }
  return route.files ? linkPreviewBots : publicContentBots;
}

function redirectToLocale(context: APIContext, path: string) {
  const stored = context.cookies.get("locale")?.value;
  const locale = isLocale(stored)
    ? stored
    : resolveLocale(context.preferredLocale ?? defaultLocale);
  const redirect = context.redirect(
    `/${locale}${path === "/" ? "" : path}${context.url.search}`,
    307
  );
  redirect.headers.set("Vary", "Accept-Language, Cookie");
  return redirect;
}

function renderLocalizedPage(
  context: APIContext,
  next: MiddlewareNext,
  route: RequestRoute
) {
  const { cookies, url } = context;
  // Astro decodes the route. Redirect with the original escaped slug or OneDrive name.
  const path = new URL(context.request.url).pathname;
  if (path.length > 1 && path.endsWith("/")) {
    return context.redirect(
      url.origin + path.replace(trailingSlash, "") + url.search,
      308
    );
  }
  if (route.preview) {
    return renderPreview(context, next, path);
  }
  if (unlocalizedRoute.test(url.pathname)) {
    return redirectToLocale(context, path);
  }
  if (context.params.locale && !isLocale(context.params.locale)) {
    return context.rewrite("/404");
  }

  const prefix = context.originPathname.split("/")[1];
  const locale = isLocale(prefix) ? prefix : defaultLocale;
  // Files has no shared page cache. Reader pages persist this preference in the browser.
  if (route.rememberFilesLocale && cookies.get("locale")?.value !== locale) {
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

function applyResponsePolicy(
  context: APIContext,
  route: RequestRoute,
  response: Response
) {
  const { headers } = response;
  if (route.preview || context.locals.preview) {
    context.cache.set(false);
    headers.set("Cache-Control", "private, no-store");
    headers.set("X-Robots-Tag", "noindex, nofollow");
    headers.set("Referrer-Policy", "no-referrer");
  } else if (
    route.readerPage &&
    headers.get("Content-Type")?.startsWith("text/html")
  ) {
    headers.set("Content-Security-Policy-Report-Only", readerPolicy);
  }
  route.headers.forEach((value, key) => {
    if (!headers.has(key)) {
      headers.set(key, value);
    }
  });
  return response;
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { routePattern } = context;
  const route = classifyRequest(context);
  if (route.studio) {
    const response = await next();
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }
  if (
    standaloneRoutes.has(routePattern) ||
    routePattern.startsWith("/_server-islands/")
  ) {
    return next();
  }

  // A missing draft rewrites to the error page inside its existing Sanity request.
  const previewError = context.locals.preview && routePattern === "/404";
  if (previewControls.has(routePattern) || previewError) {
    return applyResponsePolicy(context, route, await next());
  }
  const denied = await protectRequest(allowedBots(route), context.request);
  const response = denied ?? (await renderLocalizedPage(context, next, route));
  return applyResponsePolicy(context, route, response);
});
