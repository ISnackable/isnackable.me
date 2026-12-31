import { sanityClient } from "@repo/cms/server/client";
import { previewPerspective } from "@repo/cms/server/preview-session";
import { localizedPath, previewPrefix, routes } from "@repo/config/routes";
import { defaultLocale } from "@repo/internationalization/locales";
import {
  type PreviewUrlValidateUrlResult,
  urlSearchParamPreviewPathname,
  urlSearchParamPreviewSecret,
  validatePreviewUrl,
} from "@sanity/preview-url-secret";
import type { APIRoute } from "astro";
import { previewTarget, setPreview } from "@/server/preview";

export const GET: APIRoute = async (context) => {
  const { url, redirect } = context;
  const token = process.env.SANITY_API_READ_TOKEN;
  if (!token) {
    return new Response("Preview unavailable", { status: 503 });
  }
  if (!url.searchParams.get(urlSearchParamPreviewSecret)) {
    return new Response("Invalid preview secret", { status: 401 });
  }
  const path =
    url.searchParams.get(urlSearchParamPreviewPathname) ??
    previewPrefix + localizedPath(defaultLocale, routes.home);
  const target = previewTarget(path, url);
  if (!target) {
    return new Response("Invalid preview path", { status: 400 });
  }

  let preview: PreviewUrlValidateUrlResult;
  try {
    preview = await validatePreviewUrl(
      sanityClient.withConfig({ token, useCdn: false }),
      url.href
    );
  } catch {
    return new Response("Preview unavailable", { status: 503 });
  }
  if (!preview.isValid) {
    return new Response("Invalid preview secret", { status: 401 });
  }

  const { data: perspective } = previewPerspective.safeParse(
    preview.studioPreviewPerspective ?? "drafts"
  );
  if (!perspective) {
    return new Response("Unsupported preview perspective", { status: 400 });
  }

  await setPreview(context, token, perspective);
  return redirect(target.href, 303);
};
