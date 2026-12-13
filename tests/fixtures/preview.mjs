import {
  createPreviewSession,
  previewCookie,
} from "../../packages/cms/preview-session.ts";

// The test Worker handles draft queries locally unless given a real Viewer token.
export const previewToken =
  process.env.SANITY_API_READ_TOKEN || "test-only-preview-token";
export const draftTitle = "Unpublished portfolio title";

export async function enterPreview(page, baseURL) {
  await page.context().addCookies([
    {
      name: previewCookie,
      value: await createPreviewSession(previewToken),
      url: baseURL,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}
