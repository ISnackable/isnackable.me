import { serveThumbnailRequest } from "@repo/files/server/content";
import type { APIRoute } from "astro";

export const GET: APIRoute = ({ request }) => serveThumbnailRequest(request);
