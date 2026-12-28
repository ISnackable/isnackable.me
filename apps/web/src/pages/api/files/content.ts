import {
  publicContentHeaders,
  serveFileRequest,
} from "@repo/files/server/content";
import type { APIRoute } from "astro";

export const GET: APIRoute = ({ request }) => serveFileRequest(request);

export const HEAD = GET;

export function OPTIONS() {
  return new Response(null, {
    headers: {
      ...publicContentHeaders,
      "Access-Control-Allow-Headers": "Range",
      "Access-Control-Allow-Methods": "GET, HEAD",
      Allow: "GET, HEAD, OPTIONS",
    },
    status: 204,
  });
}
