import type { APIRoute } from "astro";
import { socialImage } from "@/lib/social-image";

export const GET: APIRoute = ({ locals }) =>
  socialImage({ kind: "resume" }, locals.locale);
