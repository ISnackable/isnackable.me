import { serveArchiveRequest } from "@repo/files/server/archive";
import type { APIRoute } from "astro";
import { secure } from "@/lib/secure";

export const POST: APIRoute = ({ request }) =>
  serveArchiveRequest(request, secure);
