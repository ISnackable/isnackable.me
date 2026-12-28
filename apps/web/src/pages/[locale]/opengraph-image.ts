import type { APIRoute } from "astro";
import { socialImage } from "@/server/seo/social-image";

export const GET: APIRoute = ({ locals }) =>
  socialImage({ kind: "home" }, locals.locale);
