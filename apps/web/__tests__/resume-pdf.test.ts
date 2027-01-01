import { evaluate, parse } from "groq-js";
import { JSDOM } from "jsdom";
import { expect, test } from "vitest";

import { RESUME_QUERY } from "@repo/cms/queries/resume";
import en from "@repo/internationalization/messages/en.json";
import ja from "@repo/internationalization/messages/ja.json";
import zh from "@repo/internationalization/messages/zh.json";

import StandardResume from "../src/components/resume/StandardResume.astro";
import { render } from "./render";

const hash = "b60d86f91cd75551a44a2859fa244c4a4a30ef26";
const pdfUrl = `https://cdn.sanity.io/files/example/production/${hash}.pdf`;

test.each([
  ["en", en],
  ["ja", ja],
  ["zh", zh],
] as const)(
  "the %s résumé links directly to its uploaded Sanity PDF",
  async (locale, dictionary) => {
    const fileId = `file-${hash}-pdf`;
    const dataset = [
      { _id: "other-locale", _type: "resume", language: "fr" },
      {
        _id: `resume-${locale}`,
        _type: "resume",
        language: locale,
        firstName: "Author",
        lastName: "Name",
        pdf: { _type: "file", asset: { _type: "reference", _ref: fileId } },
      },
      {
        _id: fileId,
        _type: "sanity.fileAsset",
        url: pdfUrl,
        mimeType: "application/pdf",
        originalFilename: "private-path.pdf",
      },
    ];
    const profile = await (
      await evaluate(parse(RESUME_QUERY), { dataset, params: { locale } })
    ).get();

    expect(profile.pdf).toEqual({ url: pdfUrl, mimeType: "application/pdf" });
    const html = await render(StandardResume, {
      profile,
      locale,
      copy: dictionary.web.resume,
    });
    const { document } = new JSDOM(html).window;
    const link = document.querySelector<HTMLAnchorElement>("a#download-resume");

    expect(link?.href).toBe(`${pdfUrl}?dl=resume-${locale}.pdf`);
    expect(link?.download).toBe(`resume-${locale}.pdf`);
    expect(link?.textContent?.trim()).toBe(dictionary.web.resume.downloadPdf);
    expect(html).not.toContain("private-path.pdf");
  },
);

test.each([
  null,
  { url: null, mimeType: "application/pdf" },
  { url: pdfUrl, mimeType: "text/plain" },
  {
    url: "https://cdn.sanity.io.example.com/files/example/production/test.pdf",
    mimeType: "application/pdf",
  },
  {
    url: "https://cdn.sanity.io/files/example/production/test.pdf?dl=wrong",
    mimeType: "application/pdf",
  },
  { url: "javascript:alert(1)", mimeType: "application/pdf" },
])("unavailable or invalid PDFs leave the HTML résumé usable", async (pdf) => {
  const html = await render(StandardResume, {
    copy: en.web.resume,
    locale: "en",
    profile: { displayName: "Author", pdf },
  });
  const { document } = new JSDOM(html).window;

  expect(document.querySelector("h1")?.textContent?.trim()).toBe("Author");
  expect(document.querySelector("#download-resume")).toBeNull();
});
