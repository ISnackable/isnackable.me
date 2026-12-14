import type { APIRoute } from "astro";
import { getContentSlug } from "@/lib/routes";
import { socialImage } from "@/lib/social-image";

export const GET: APIRoute = ({ locals, request }) =>
  socialImage(
    { kind: "project", slug: getContentSlug(request) },
    locals.locale
  );
