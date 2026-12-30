import { withSanity } from "@repo/cms/server/fetch";
import {
  createPreviewSession,
  type PreviewPerspective,
  previewCookie,
  previewLifetimeSeconds,
  verifyPreviewSession,
} from "@repo/cms/server/preview-session";
import { previewPrefix } from "@repo/config/routes";
import { getPortfolioDictionary } from "@repo/internationalization/dictionaries";
import { withoutSecretSearchParams } from "@sanity/preview-url-secret/without-secret-search-params";
import type { APIContext, MiddlewareNext } from "astro";
import { readerLocale } from "@/lib/routes";

export function previewTarget(path: string, url: URL) {
  const target = URL.parse(path, url.origin);
  if (
    !target ||
    target.origin !== url.origin ||
    target.username ||
    target.password ||
    !target.pathname.startsWith(`${previewPrefix}/`) ||
    !readerLocale(target.pathname.slice(previewPrefix.length))
  ) {
    return;
  }
  return withoutSecretSearchParams(target);
}

export async function readPreview({ cookies }: APIContext) {
  const token = process.env.SANITY_API_READ_TOKEN;
  const session = cookies.get(previewCookie)?.value;
  if (token && session) {
    const verified = await verifyPreviewSession(session, token);
    if (verified) {
      return { token, ...verified };
    }
  }
}

export async function setPreview(
  { cookies, url }: APIContext,
  token: string,
  perspective: PreviewPerspective,
  expiresAt = Math.floor(Date.now() / 1000) + previewLifetimeSeconds
) {
  // Studio and its iframe are same-origin. Keep preview credentials off all public requests.
  cookies.set(
    previewCookie,
    await createPreviewSession(token, perspective, expiresAt),
    {
      path: previewPrefix,
      sameSite: "lax",
      secure: url.protocol === "https:",
      httpOnly: true,
      expires: new Date(expiresAt * 1000),
    }
  );
}

export async function renderPreview(
  context: APIContext,
  next: MiddlewareNext,
  encodedPath: string
) {
  const { request, url } = context;
  const path = encodedPath.slice(previewPrefix.length);
  const locale = readerLocale(path);
  // Check both the raw URL and Astro's normalized path before rewriting. This also rejects network-path redirects.
  if (
    !locale ||
    !encodedPath.startsWith(previewPrefix) ||
    (request.method !== "GET" && request.method !== "HEAD") ||
    readerLocale(url.pathname.slice(previewPrefix.length)) !== locale
  ) {
    return context.rewrite("/404");
  }
  const session = await readPreview(context);
  if (!session) {
    return context.redirect(path + url.search, 307);
  }
  // Preserve the encoded preview URL even if a missing draft rewrites to /404.
  context.locals.preview = {
    perspective: session.perspective,
    path: encodedPath + url.search,
  };
  context.locals.locale = locale;
  context.locals.dictionary = await getPortfolioDictionary(locale);
  const target = new URL(path + url.search, url.origin);
  return withSanity(session, () => next(target));
}
