import { waitUntil } from "cloudflare:workers";
import { serveBrowseRequest } from "@files/lib/files/browse";
import type { APIRoute } from "astro";

export const GET: APIRoute = ({ request }) =>
  serveBrowseRequest(request, waitUntil);
