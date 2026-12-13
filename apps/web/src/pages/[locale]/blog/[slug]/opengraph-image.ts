import type { APIRoute } from "astro";
import { socialImage } from "@/lib/social-image";

export const GET: APIRoute = ({ locals, params }) =>
  socialImage({ kind: "post", slug: params.slug as string }, locals.locale);
