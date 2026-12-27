import { previewPerspective } from "@repo/cms/server/preview-session";
import type { APIRoute } from "astro";
import { readPreview, setPreview } from "@/server/preview";

export const POST: APIRoute = async (context) => {
  const { request, url } = context;
  if (request.headers.get("origin") !== url.origin) {
    return new Response(null, { status: 403 });
  }
  const session = await readPreview(context);
  if (!session) {
    return new Response(null, { status: 403 });
  }
  const body: unknown = await request.json().catch(() => null);
  const perspective =
    body && typeof body === "object" && "perspective" in body
      ? previewPerspective(body.perspective)
      : undefined;
  if (!perspective) {
    return new Response(null, { status: 400 });
  }
  await setPreview(context, session.token, perspective, session.expiresAt);
  return new Response(null, { status: 204 });
};
