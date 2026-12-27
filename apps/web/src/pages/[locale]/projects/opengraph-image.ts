import type { APIRoute } from "astro";
import { socialImage } from "@/server/seo/social-image";

export const GET: APIRoute = ({ locals }) =>
  socialImage({ kind: "projects" }, locals.locale);
