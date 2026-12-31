import { defineMiddleware } from "astro:middleware";
import { withSanity } from "@repo/cms/server/fetch";
import {
  localizedPath,
  previewPrefix,
  routes,
  studioPrefix,
} from "@repo/config/routes";
import { getPortfolioDictionary } from "@repo/internationalization/dictionaries";
import {
  defaultLocale,
  isLocale,
  resolveLocale,
} from "@repo/internationalization/locales";
import { readerPolicy } from "@repo/security/reader";
import type { APIContext, MiddlewareNext } from "astro";
import { renderPreview } from "@/server/preview";
import { cacheReaderResponse } from "@/server/reader-cache";
import { type RequestPolicy, requestPolicy } from "@/server/request-policy";

const trailingSlash = /\/+$/;
const localizedRoutes = new Set<string>(Object.values(routes));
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

function redirectToLocale(context: APIContext, path: string) {
  const stored = context.cookies.get("locale")?.value;
  const locale = isLocale(stored)
    ? stored
    : resolveLocale(context.preferredLocale ?? defaultLocale);
  const redirect = context.redirect(
    localizedPath(locale, path) + context.url.search,
    307
  );
  redirect.headers.set("Vary", "Accept-Language, Cookie");
  return redirect;
}

function renderLocalizedPage(
  context: APIContext,
  next: MiddlewareNext,
  policy: RequestPolicy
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
  if (policy.kind === "preview") {
    return renderPreview(context, next, path);
  }
  if (
    url.pathname === "/" ||
    localizedRoutes.has(`/${url.pathname.split("/", 2)[1]}`)
  ) {
    return redirectToLocale(context, path);
  }
  if (context.params.locale && !isLocale(context.params.locale)) {
    return context.rewrite("/404");
  }

  const prefix = context.originPathname.split("/")[1];
  const locale = isLocale(prefix) ? prefix : defaultLocale;
  // Files has no shared page cache. Reader pages persist this preference in the browser.
  if (
    policy.kind === "files" &&
    policy.rememberLocale &&
    cookies.get("locale")?.value !== locale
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

function applyResponsePolicy(
  context: APIContext,
  policy: RequestPolicy,
  response: Response
) {
  const { headers } = response;
  if (policy.kind === "preview" || context.locals.preview) {
    context.cache.set(false);
    headers.set("Cache-Control", "private, no-store");
    headers.set("X-Robots-Tag", "noindex, nofollow");
    headers.set("Referrer-Policy", "no-referrer");
  } else if (
    policy.kind === "reader" &&
    policy.readerPage &&
    headers.get("Content-Type")?.startsWith("text/html")
  ) {
    headers.set("Content-Security-Policy-Report-Only", readerPolicy);
  }
  policy.headers.forEach((value, key) => {
    if (!headers.has(key)) {
      headers.set(key, value);
    }
  });
  return response;
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { routePattern } = context;
  if (
    context.url.pathname === studioPrefix ||
    context.url.pathname.startsWith(`${studioPrefix}/`)
  ) {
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

  const policy = requestPolicy(context);
  // A missing draft rewrites to the error page inside its existing Sanity request.
  const previewError = context.locals.preview && routePattern === "/404";
  const response =
    previewControls.has(routePattern) || previewError
      ? await next()
      : await renderLocalizedPage(context, next, policy);
  return applyResponsePolicy(context, policy, response);
});
