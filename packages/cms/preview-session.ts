import { jwtVerify, SignJWT } from "jose";

export const previewCookie = "sanity-preview";
export const previewLifetimeSeconds = 4 * 60 * 60;
export type PreviewPerspective = "drafts" | "published";
const audience = "studio-preview";

// Rotating the server's Viewer token also invalidates every preview session.
function signingKey(token: string) {
  return new TextEncoder().encode(`sanity-preview:${token}`);
}

export function createPreviewSession(
  token: string,
  perspective: PreviewPerspective
) {
  return new SignJWT({ perspective })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(audience)
    .setExpirationTime(`${previewLifetimeSeconds}s`)
    .sign(signingKey(token));
}

export async function verifyPreviewSession(
  session: string,
  token: string
): Promise<PreviewPerspective | undefined> {
  try {
    const { payload } = await jwtVerify(session, signingKey(token), {
      algorithms: ["HS256"],
      audience,
      requiredClaims: ["exp"],
    });
    if (
      payload.perspective === "drafts" ||
      payload.perspective === "published"
    ) {
      return payload.perspective;
    }
  } catch {
    // Invalid and expired cookies fall back to the published site.
  }
}

export function privatePreviewResponse(response: Response) {
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
