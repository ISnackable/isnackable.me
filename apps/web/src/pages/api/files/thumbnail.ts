import type { APIRoute } from "astro";

import { serveThumbnailRequest } from "@repo/files/server/content";

export const GET: APIRoute = ({ request }) => serveThumbnailRequest(request);
