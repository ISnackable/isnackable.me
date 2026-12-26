import { waitUntil } from "cloudflare:workers";
import { serveBrowseRequest } from "@repo/files/server/browse";
import type { APIRoute } from "astro";

export const GET: APIRoute = ({ request }) =>
  serveBrowseRequest(request, waitUntil);
