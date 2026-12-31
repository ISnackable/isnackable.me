// The test Worker handles draft queries locally unless given a real Viewer token.
export const previewToken = process.env.SANITY_API_READ_TOKEN || "test-only-preview-token";

export const draftResumePdf =
  "https://cdn.sanity.io/files/example/production/b60d86f91cd75551a44a2859fa244c4a4a30ef26.pdf";

export const draftTitle = "Unpublished portfolio title";

export async function enterPreview(page, path) {
  const response = await page.request.get("/preview/enable", {
    params: {
      "sanity-preview-pathname": `/preview${path}`,
      "sanity-preview-secret": "local-preview-fixture",
    },
    maxRedirects: 0,
  });

  if (response.status() !== 303) {
    throw new Error(`Expected preview redirect, got ${response.status()}`);
  }

  return page.goto(response.headers().location);
}
