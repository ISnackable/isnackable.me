import { jwtVerify, SignJWT } from "jose";

export const previewCookie = "sanity-preview-session";
export const previewLifetimeSeconds = 4 * 60 * 60;
export type PreviewPerspective = "drafts" | "published" | string[];
const audience = "studio-preview";
const releaseId = /^[a-zA-Z0-9_-]+$/;

// Presentation sends comma-separated perspectives on entry and arrays on picker changes.
export function previewPerspective(
  value: unknown
): PreviewPerspective | undefined {
  if (value === "drafts" || value === "published") {
    return value;
  }
  const stack = typeof value === "string" ? value.split(",") : value;
  if (
    Array.isArray(stack) &&
    stack.length &&
    stack.every(
      (id) =>
        typeof id === "string" &&
        id !== "raw" &&
        id !== "previewDrafts" &&
        releaseId.test(id)
    )
  ) {
    return stack;
  }
}

// Rotating the server's Viewer token also invalidates every preview session.
function signingKey(token: string) {
  return new TextEncoder().encode(`sanity-preview:${token}`);
}

export function createPreviewSession(
  token: string,
  perspective: PreviewPerspective,
  expiresAt = Math.floor(Date.now() / 1000) + previewLifetimeSeconds
) {
  return new SignJWT({ perspective })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(audience)
    .setExpirationTime(expiresAt)
    .sign(signingKey(token));
}

export async function verifyPreviewSession(session: string, token: string) {
  try {
    const { payload } = await jwtVerify(session, signingKey(token), {
      algorithms: ["HS256"],
      audience,
      requiredClaims: ["exp"],
    });
    const perspective = previewPerspective(payload.perspective);
    if (perspective && payload.exp) {
      return { perspective, expiresAt: payload.exp };
    }
  } catch {
    // Invalid and expired cookies grant no access.
  }
}
