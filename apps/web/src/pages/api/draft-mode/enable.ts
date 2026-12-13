import { client } from "@repo/cms/client";
import { createPreviewSession, previewCookie } from "@repo/cms/preview-session";
import { validatePreviewUrl } from "@sanity/preview-url-secret";
import {
  perspectiveCookieName,
  variantCookieName,
} from "@sanity/preview-url-secret/constants";
import type { APIRoute } from "astro";

export const GET: APIRoute = async ({ cookies, url, redirect }) => {
  const token = process.env.SANITY_API_READ_TOKEN;
  if (!(client && token)) {
    return new Response("Preview unavailable", { status: 503 });
  }
  const preview = await validatePreviewUrl(client, url.href);
  if (!preview.isValid) {
    return new Response("Invalid preview secret", { status: 401 });
  }

  const target = new URL(preview.redirectTo || "/", url.origin);
  if (target.origin !== url.origin) {
    return new Response("Invalid preview path", { status: 400 });
  }

  const options = {
    path: "/",
    sameSite: "lax" as const,
    secure: url.protocol === "https:",
  };
  cookies.set(previewCookie, await createPreviewSession(token), {
    ...options,
    httpOnly: true,
  });

  // Presentation may change these preferences in the browser. They only
  // take effect alongside the separate, signed HttpOnly session.
  cookies.set(
    perspectiveCookieName,
    preview.studioPreviewPerspective || "drafts",
    options
  );
  if (preview.studioPreviewVariant) {
    cookies.set(variantCookieName, preview.studioPreviewVariant, options);
  } else {
    cookies.delete(variantCookieName, { path: "/" });
  }

  const response = redirect(target.href, 303);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
};
