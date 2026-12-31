import type { APIRoute } from "astro";
import { waitUntil } from "cloudflare:workers";

import { serveBrowseRequest } from "@repo/files/server/browse";

export const GET: APIRoute = ({ request }) => serveBrowseRequest(request, waitUntil);
