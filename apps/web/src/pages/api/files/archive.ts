import { serveArchiveRequest } from "@files/lib/files/archive";
import type { APIRoute } from "astro";
import { secure } from "@/lib/secure";

export const POST: APIRoute = ({ request }) =>
  serveArchiveRequest(request, secure);
