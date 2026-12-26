import { expect, test } from "@playwright/test";
import { draftResumePdf, enterPreview } from "../fixtures/preview.mjs";

test.use({ javaScriptEnabled: false });

test("the uploaded PDF is a direct link and draft downloads stay out of public pages", async ({
  page,
  baseURL,
  request,
}) => {
  await enterPreview(page, baseURL);
  const response = await page.goto("/en/resume");
  expect(response?.status()).toBe(200);
  expect(response?.headers()["cache-control"]).toContain("private");
  expect(response?.headers()["cache-control"]).toContain("no-store");

  const download = page.getByRole("link", { name: "Download PDF" });
  await expect(download).toBeVisible();
  await expect(download).toHaveAttribute(
    "href",
    `${draftResumePdf}?dl=resume-en.pdf`
  );
  await expect(download).toHaveAttribute("download", "resume-en.pdf");

  const published = await request.get("/en/resume");
  expect(published.status()).toBe(200);
  expect(await published.text()).not.toContain(draftResumePdf);
});
