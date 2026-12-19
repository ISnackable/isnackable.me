import { client } from "@repo/cms/client";
import {
  createPreviewSession,
  previewCookie,
  previewLifetimeSeconds,
  privatePreviewResponse,
} from "@repo/cms/preview-session";
import {
  type PreviewUrlValidateUrlResult,
  urlSearchParamPreviewPathname,
  urlSearchParamPreviewSecret,
  validatePreviewUrl,
} from "@sanity/preview-url-secret";
import { withoutSecretSearchParams } from "@sanity/preview-url-secret/without-secret-search-params";
import type { APIRoute } from "astro";

function reject(message: string, status: number) {
  return privatePreviewResponse(new Response(message, { status }));
}

export const GET: APIRoute = async ({ cookies, url, redirect }) => {
  const token = process.env.SANITY_API_READ_TOKEN;
  if (!token) {
    return reject("Preview unavailable", 503);
  }
  if (!url.searchParams.get(urlSearchParamPreviewSecret)) {
    return reject("Invalid preview secret", 401);
  }
  const path = url.searchParams.get(urlSearchParamPreviewPathname) || "/";
  if (!URL.canParse(path, url.origin)) {
    return reject("Invalid preview path", 400);
  }
  const target = withoutSecretSearchParams(new URL(path, url.origin));
  if (target.origin !== url.origin || target.username || target.password) {
    return reject("Invalid preview path", 400);
  }

  let preview: PreviewUrlValidateUrlResult;
  try {
    preview = await validatePreviewUrl(client.withConfig({ token }), url.href);
  } catch {
    return reject("Preview unavailable", 503);
  }
  if (!preview.isValid) {
    return reject("Invalid preview secret", 401);
  }

  const perspective = preview.studioPreviewPerspective ?? "drafts";
  if (perspective !== "drafts" && perspective !== "published") {
    return reject("Unsupported preview perspective", 400);
  }

  cookies.set(previewCookie, await createPreviewSession(token, perspective), {
    path: "/",
    sameSite: "lax",
    secure: url.protocol === "https:",
    httpOnly: true,
    maxAge: previewLifetimeSeconds,
  });
  return privatePreviewResponse(redirect(target.href, 303));
};
