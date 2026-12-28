import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";

export const previewCookie = "sanity-preview-session";
export const previewLifetimeSeconds = 4 * 60 * 60;
const audience = "studio-preview";

const releaseId = z
  .string()
  .regex(/^[a-zA-Z0-9_-]+$/)
  .refine((id) => id !== "raw" && id !== "previewDrafts");
const releaseStack = z.array(releaseId).nonempty();

// The picker sends an array. The entry URL carries the same stack as CSV.
export const previewPerspective = z.union([
  z.enum(["drafts", "published"]),
  releaseStack,
  z
    .string()
    .transform((value) => value.split(","))
    .pipe(releaseStack),
]);
export type PreviewPerspective = z.infer<typeof previewPerspective>;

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
    const { data: perspective } = previewPerspective.safeParse(
      payload.perspective
    );
    if (perspective && payload.exp) {
      return { perspective, expiresAt: payload.exp };
    }
  } catch {
    // Invalid and expired cookies grant no access.
  }
}
