import {
  createPreviewSession,
  previewCookie,
} from "../../packages/cms/preview-session.ts";

// The test Worker handles draft queries locally unless given a real Viewer token.
export const previewToken =
  process.env.SANITY_API_READ_TOKEN || "test-only-preview-token";
export const draftResumePdf =
  "https://cdn.sanity.io/files/example/production/b60d86f91cd75551a44a2859fa244c4a4a30ef26.pdf";
export const draftTitle = "Unpublished portfolio title";

export async function enterPreview(page, baseURL, perspective = "drafts") {
  await page.context().addCookies([
    {
      name: previewCookie,
      value: await createPreviewSession(previewToken, perspective),
      url: baseURL,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}
