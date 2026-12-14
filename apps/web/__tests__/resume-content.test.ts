import { RESUME_QUERY } from "@repo/cms/queries";
import en from "@repo/internationalization/messages/en.json";
import ja from "@repo/internationalization/messages/ja.json";
import zh from "@repo/internationalization/messages/zh.json";
import { evaluate, parse as parseGroq } from "groq-js";
import { JSDOM } from "jsdom";
import { parse } from "smol-toml";
import { expect, test } from "vitest";
import { generateTypstProject } from "../src/components/resume/generate-typst-project";
import StandardResume from "../src/components/resume/StandardResume.astro";
import { render } from "./render";

const copy = {
  locale: "en",
  copy: en.web.resume,
  retry: en.web.errors.retry,
};

const profile = {
  firstName: "Metadata first name",
  lastName: "Metadata last name",
};

test("the résumé query preserves a missing issuer instead of substituting Organization", async () => {
  const params = { locale: "en" };
  const dataset = [
    {
      _id: "resume-en",
      _type: "resume",
      language: "en",
      ...profile,
      certificates: [
        {
          _key: "certificate",
          title: "A certificate",
          society: "Old organization",
        },
      ],
    },
  ];
  const result = await (
    await evaluate(parseGroq(RESUME_QUERY), { dataset, params })
  ).get();
  expect(result.certificates[0].issuer).toBeNull();
});

test("the web résumé uses only Display name, with a generic placeholder when it is empty", async () => {
  const missing = await render(StandardResume, {
    ...copy,
    profile,
    pdfHref: "/en/resume/pdf?revision=current",
  });
  expect(missing).toContain(en.web.resume.placeholderName);
  expect(missing).not.toContain(profile.firstName);
  expect(missing).not.toContain(profile.lastName);
  expect(missing).toContain(
    'href="/en/resume/pdf?revision=current" rel="nofollow"'
  );
  const authored = await render(StandardResume, {
    ...copy,
    profile: { ...profile, displayName: "Résumé identity" },
    pdfHref: "/en/resume/pdf?preview=1",
  });
  const { document } = new JSDOM(authored).window;
  expect(document.querySelector("h1")?.textContent?.trim()).toBe(
    "Résumé identity"
  );
  expect(
    document.querySelector("#download-resume")?.getAttribute("data-placeholder")
  ).toBe(en.web.resume.placeholderName);
});

test("a preview keeps its selected sections and the portrait has an initials fallback", async () => {
  const html = await render(StandardResume, {
    ...copy,
    profile: {
      ...profile,
      displayName: "Test Author",
      profilePhoto: {
        asset: {
          _id: "image-example-2000x1000-png",
          url: "https://cdn.sanity.io/images/example/production/example-2000x1000.png",
        },
      },
      sectionOrder: [`projects${"\u200b".repeat(8)}`],
      experiences: [{ title: "Omitted job" }],
      projects: [{ title: "Selected project" }],
    },
    pdfHref: "/en/resume/pdf?preview=1",
  });
  const { document } = new JSDOM(html).window;
  expect(document.querySelector("h3")?.textContent).toContain(
    "Selected project"
  );
  expect(html).not.toContain("Omitted job");
  const portrait = document.querySelector("#resume-portrait");
  expect(portrait?.querySelector("img")?.alt).toBe("Test Author");
  expect(portrait?.querySelector("span")?.textContent?.trim()).toBe("TA");
});

test("the PDF worker only fetches visible assets in selected sections", () => {
  const logo = { asset: { url: "https://cdn.sanity.io/logo.png" } };
  const content = {
    ...profile,
    profilePhoto: logo,
    projects: [{ _key: "visible", title: "Selected", logo }],
    education: [{ _key: "hidden", title: "学歴", logo }],
    publicationBibliography: { bibFile: logo },
    sectionOrder: ["projects"],
  };
  const project = generateTypstProject(
    content,
    "en",
    en.web.resume.placeholderName
  );
  expect(project.files["profile_en/education.typ"]).toBeUndefined();
  expect(project.assets).toEqual({
    "assets/avatar.png": logo.asset.url,
    "assets/logos/visible.png": logo.asset.url,
  });
  const hidden = generateTypstProject(
    { ...content, layout: { showEntryLogos: false, showProfilePhoto: false } },
    "en",
    en.web.resume.placeholderName
  );
  expect(hidden.assets).toEqual({});
  expect(hidden.files["cv.typ"]).not.toContain("profile-photo");
  expect(hidden.files["profile_en/projects.typ"]).not.toContain("logo:");
});

test.each([
  ["en", en],
  ["ja", ja],
  ["zh", zh],
] as const)(
  "%s PDF uses the localized placeholder without borrowing first and last names",
  (locale, dictionary) => {
    const placeholder = dictionary.web.resume.placeholderName;
    const project = generateTypstProject(profile, locale, placeholder);
    const metadata = parse(project.files[`profile_${locale}/metadata.toml`]);
    expect(metadata.personal).toMatchObject({
      display_name: placeholder,
      first_name: placeholder,
      last_name: "",
    });
  }
);

test("PDF header and footer share Display name, and certificate issuers do not borrow legacy organizations", () => {
  const project = generateTypstProject(
    {
      ...profile,
      displayName: "Résumé identity",
      certificates: [
        { title: "Legacy entry", society: "Unrelated organization" },
        {
          title: "Current entry",
          issuer: "Correct issuer",
          society: "Another legacy organization",
        },
      ],
    },
    "en",
    en.web.resume.placeholderName
  );
  const metadata = parse(project.files["profile_en/metadata.toml"]);
  expect(metadata.personal).toMatchObject({
    display_name: "Résumé identity",
    first_name: "Résumé identity",
    last_name: "",
  });
  const certificates = project.files["profile_en/certificates.typ"];
  expect(certificates).toContain("Correct issuer");
  expect(certificates).not.toContain("Unrelated organization");
  expect(certificates).not.toContain("Another legacy organization");
});

test("PDF exports leave absent entry details blank and localize the footer", () => {
  const project = generateTypstProject(
    {
      ...profile,
      projects: [{ title: "プロジェクト名" }],
      experiences: [
        {
          society: "勤務先",
          roles: [{ title: "職名" }, { title: "前職", date: "2024–2025" }],
        },
        {
          title: "研究員",
          society: "研究所",
          date: "2025年",
          location: "東京",
        },
      ],
      certificates: [{ title: "資格名" }],
    },
    "ja",
    ja.web.resume.placeholderName
  );
  const metadata = parse(project.files["profile_ja/metadata.toml"]);
  expect(project.locale).toBe("ja");
  expect(metadata.layout).toMatchObject({
    fonts: { regular_fonts: ["IBM Plex Sans", "Noto Sans CJK JP"] },
  });
  expect(metadata.cv_footer).toBe("履歴書");
  expect(project.files["profile_ja/projects.typ"]).toContain(
    "society: [プロジェクト名],\n  title: [],\n  date: [],\n  location: []"
  );
  const experience = project.files["profile_ja/professional.typ"];
  expect(experience).toContain("society: [勤務先],\n  location: []");
  expect(experience).toContain('title: [職名],\n  date: ""');
  expect(experience).toContain('title: [前職],\n  date: "2024–2025"');
  expect(experience).toContain(
    "society: [研究所],\n  title: [研究員],\n  date: [2025年],\n  location: [東京]"
  );
  expect(project.files["profile_ja/certificates.typ"]).toContain(
    "date: [],\n  title: [資格名]"
  );
});
