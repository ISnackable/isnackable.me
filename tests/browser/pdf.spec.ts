import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("the Typst compiler is a compressed Cloudflare asset", async ({
  request,
}) => {
  const response = await request.get("/typst/compiler.gz");
  expect(response.status()).toBe(200);
  const bytes = await response.body();
  expect(bytes.byteLength).toBeLessThan(25 * 1024 * 1024);
  expect(bytes.subarray(0, 2).toString("hex")).toBe("1f8b");
});

test("resume loads the PDF compiler only after a user requests a download", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const compilerRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/typst/compiler.gz")) {
      compilerRequests.push(request.url());
    }
  });
  await page.goto("/en/resume");
  const link = page.getByRole("link", { name: "Download PDF" });
  await expect(link).toBeVisible();
  await expect(link).not.toHaveAttribute("data-automatic");
  expect(compilerRequests).toHaveLength(0);
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 110_000 }),
    link.click(),
  ]);
  expect(compilerRequests).toHaveLength(1);
  expect(download.suggestedFilename().endsWith(".pdf")).toBe(true);
  const document = await readFile(await download.path());
  expect(document.subarray(0, 5).toString()).toBe("%PDF-");
});

test("the preview PDF URL rejects public requests after a published download", async ({
  request,
}) => {
  const published = await request.get("/en/resume/pdf");
  expect(published.status()).toBe(200);
  expect(published.headers()["cache-control"]).toContain("no-store");
  expect(await published.text()).toContain("data-automatic");
  const preview = await request.get("/en/resume/pdf?preview=1");
  expect(preview.status()).toBe(404);
});
