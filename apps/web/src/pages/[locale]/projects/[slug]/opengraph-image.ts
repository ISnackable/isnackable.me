import type { APIRoute } from "astro";
import { getContentSlug } from "@/lib/routes";
import { socialImage } from "@/lib/social-image";

export const GET: APIRoute = ({ locals, request }) => {
  const slug = getContentSlug(request);
  if (!slug) {
    return new Response(null, { status: 404 });
  }
  return socialImage({ kind: "project", slug }, locals.locale);
};
