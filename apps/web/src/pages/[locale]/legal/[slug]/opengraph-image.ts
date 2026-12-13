import type { APIRoute } from "astro";
import { socialImage } from "@/lib/social-image";

export const GET: APIRoute = ({ locals, params }) =>
  socialImage({ kind: "legal", slug: params.slug as string }, locals.locale);
