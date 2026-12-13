import { jwtVerify, SignJWT } from "jose";

export const previewCookie = "sanity-preview";
const audience = "studio-preview";

// Only the same-origin Studio uses these sessions. Rotating the server's
// Viewer token also invalidates every issued preview cookie.
function signingKey(token: string) {
  return new TextEncoder().encode(`sanity-preview:${token}`);
}

export function createPreviewSession(token: string) {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(audience)
    .setExpirationTime("4h")
    .sign(signingKey(token));
}

export async function isPreviewSession(session: string, token: string) {
  try {
    await jwtVerify(session, signingKey(token), {
      algorithms: ["HS256"],
      audience,
    });
    return true;
  } catch {
    return false;
  }
}
