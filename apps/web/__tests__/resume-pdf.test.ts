import { beforeEach, expect, test, vi } from "vitest";
import { loadResume } from "../src/components/resume/load-resume";
import { resumePdfHref } from "../src/lib/routes";

const getResume = vi.hoisted(() => vi.fn());
vi.mock("@repo/cms", () => ({ resume: { get: getResume } }));

const revision = "2026-11-28T14:00:00.000Z";
const publishedHref = resumePdfHref("en", { revision });
const previewHref = resumePdfHref("en", { preview: true });

function download(href: string, draft = false) {
  return loadResume({
    locale: "en",
    url: new URL(href, "https://example.com"),
    draft,
    download: true,
  });
}

beforeEach(() => {
  getResume.mockReset().mockResolvedValue({
    _id: "resume-en",
    _updatedAt: revision,
    firstName: "Test",
    lastName: "Author",
  });
});

test("preview PDF exports inherit the selected perspective without stega", async () => {
  const view = await download(previewHref, true);
  expect(getResume).toHaveBeenCalledWith("en", { stega: false });
  expect(view?.pdfHref).toBe(previewHref);
});

test("the preview URL requires a draft session before accessing CMS content", async () => {
  expect(await download(previewHref)).toBeNull();
  expect(getResume).not.toHaveBeenCalled();
});

test("the published PDF URL always uses published content even for editors", async () => {
  const view = await download(publishedHref, true);
  expect(getResume).toHaveBeenCalledWith("en", {
    perspective: "published",
    stega: false,
  });
  expect(view?.pdfHref).toBe(publishedHref);
});

test.each(["/en/resume/pdf", "/en/resume/pdf?revision=old"])(
  "%s resolves to the current published revision",
  async (href) => {
    expect((await download(href))?.pdfHref).toBe(publishedHref);
  }
);

test("an incomplete profile cannot be downloaded", async () => {
  getResume.mockResolvedValue({ _id: "resume-en" });
  expect(await download(publishedHref)).toBeNull();
});
