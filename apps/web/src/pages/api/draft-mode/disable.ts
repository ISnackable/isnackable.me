import {
  previewCookie,
  privatePreviewResponse,
} from "@repo/cms/preview-session";
import type { APIRoute } from "astro";

export const GET: APIRoute = ({ cookies, redirect }) => {
  cookies.delete(previewCookie, { path: "/" });
  return privatePreviewResponse(redirect("/", 303));
};
