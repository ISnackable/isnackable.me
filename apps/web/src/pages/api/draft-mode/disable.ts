import { previewCookie } from "@repo/cms/preview-session";
import {
  perspectiveCookieName,
  variantCookieName,
} from "@sanity/preview-url-secret/constants";
import type { APIRoute } from "astro";

export const GET: APIRoute = ({ cookies, redirect }) => {
  for (const name of [
    previewCookie,
    perspectiveCookieName,
    variantCookieName,
  ]) {
    cookies.delete(name, { path: "/" });
  }
  const response = redirect("/", 303);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
};
