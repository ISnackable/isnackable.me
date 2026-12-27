import { previewCookie } from "@repo/cms/server/preview-session";
import { previewPrefix } from "@repo/config/routes";
import type { APIRoute } from "astro";
import { previewTarget } from "@/server/preview";

export const GET: APIRoute = ({ cookies, redirect, url }) => {
  cookies.delete(previewCookie, { path: previewPrefix });
  const target = previewTarget(url.searchParams.get("redirect") ?? "", url);
  return redirect(
    target ? target.pathname.slice(previewPrefix.length) + target.search : "/",
    303
  );
};
