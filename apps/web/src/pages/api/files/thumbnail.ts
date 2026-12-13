import { serveThumbnailRequest } from "@files/lib/files/content";
import type { APIRoute } from "astro";

export const GET: APIRoute = ({ request }) => serveThumbnailRequest(request);
