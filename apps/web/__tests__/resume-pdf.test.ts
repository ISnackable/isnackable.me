import en from "@repo/internationalization/messages/en.json";
import { NextRequest } from "next/server";
import { beforeEach, expect, test, vi } from "vitest";
import { GET } from "../app/(main)/[locale]/resume/pdf/route";
import { resumePdfHref } from "../lib/routes";

const {
  draftMode,
  getResume,
  getPortfolioDictionary,
  compileTypstProject,
  generateTypstProject,
  secure,
} = vi.hoisted(() => ({
  draftMode: vi.fn(),
  getResume: vi.fn(),
  getPortfolioDictionary: vi.fn(),
  compileTypstProject: vi.fn(),
  generateTypstProject: vi.fn(),
  secure: vi.fn(),
}));

vi.mock("next/headers", () => ({ draftMode }));
vi.mock("@repo/cms", () => ({ resume: { get: getResume } }));
vi.mock("@repo/internationalization/dictionaries", () => ({
  getPortfolioDictionary,
}));
vi.mock("@repo/typst/server", () => ({ compileTypstProject }));
vi.mock("@repo/security", () => ({ secure }));
vi.mock("../app/(main)/[locale]/resume/lib/generate-typst-project", () => ({
  generateTypstProject,
}));

const revision = "2026-11-28T14:00:00.000Z";
const publishedHref = resumePdfHref("en", { revision });
const previewHref = resumePdfHref("en", { preview: true });

function download(href: string) {
  return GET(new NextRequest(new URL(href, "https://example.com")), {
    params: Promise.resolve({ locale: "en" }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  secure.mockReset().mockResolvedValue(undefined);
  getPortfolioDictionary.mockResolvedValue(en);
  getResume.mockResolvedValue({
    _id: "resume-en",
    _updatedAt: revision,
    firstName: "Test",
    lastName: "Author",
  });
  generateTypstProject.mockReturnValue({ filename: "resume.pdf" });
  compileTypstProject.mockResolvedValue({
    pdfArtifactBase64: Buffer.from("%PDF-test").toString("base64"),
  });
});

test.each([403, 429])(
  "PDF requests denied with %i stop before reading CMS content or compiling",
  async (status) => {
    secure.mockResolvedValue(new Response(null, { status }));
    const request = new NextRequest("https://example.com/en/resume/pdf");

    const response = await GET(request, {
      params: Promise.resolve({ locale: "en" }),
    });

    expect(secure).toHaveBeenCalledExactlyOnceWith([], request, {
      requestsPerMinute: 10,
    });
    expect(response.status).toBe(status);
    expect(getResume).not.toHaveBeenCalled();
    expect(compileTypstProject).not.toHaveBeenCalled();
  }
);

test("preview PDF exports inherit the selected perspective and cannot be publicly cached", async () => {
  draftMode.mockResolvedValue({ isEnabled: true });
  const response = await download(previewHref);

  // Let the CMS resolver preserve release stacks and variants from cookies.
  // Forcing 'drafts' here would export different content from a release preview.
  expect(getResume).toHaveBeenCalledWith("en", { stega: false });
  expect(generateTypstProject).toHaveBeenCalledWith(
    expect.objectContaining({ firstName: "Test", lastName: "Author" }),
    "en",
    en.web.resume.placeholderName
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(response.headers.get("Content-Type")).toBe("application/pdf");
});

test("the preview URL requires Draft Mode before accessing CMS content", async () => {
  draftMode.mockResolvedValue({ isEnabled: false });
  const response = await download(previewHref);
  expect(response.status).toBe(404);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(getResume).not.toHaveBeenCalled();
});

test("the current revision is publicly cacheable even when the request carries a Draft Mode session", async () => {
  draftMode.mockResolvedValue({ isEnabled: true });
  const response = await download(publishedHref);

  expect(getResume).toHaveBeenCalledWith("en", {
    perspective: "published",
    stega: false,
  });
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe(
    "public, max-age=3600, s-maxage=86400"
  );
});

test.each(["/en/resume/pdf", "/en/resume/pdf?revision=old"])(
  "%s redirects to the current published revision before compiling",
  async (href) => {
    const response = await download(href);
    expect(response.status).toBe(307);
    expect(response.headers.get("Location")).toBe(
      `https://example.com${publishedHref}`
    );
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(compileTypstProject).not.toHaveBeenCalled();
  }
);
