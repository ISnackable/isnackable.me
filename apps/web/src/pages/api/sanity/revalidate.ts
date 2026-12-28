import { cache } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { revalidate } from "@/server/revalidate";

export const POST: APIRoute = (context) =>
  revalidate(context.request, context.cache.enabled ? cache : undefined);
