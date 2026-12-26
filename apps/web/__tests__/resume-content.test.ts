import { RESUME_QUERY } from "@repo/cms/queries/resume";
import en from "@repo/internationalization/messages/en.json";
import { evaluate, parse as parseGroq } from "groq-js";
import { JSDOM } from "jsdom";
import { expect, test } from "vitest";
import StandardResume from "../src/components/resume/StandardResume.astro";
import { render } from "./render";

const copy = {
  locale: "en",
  copy: en.web.resume,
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
  });
  expect(missing).toContain(en.web.resume.placeholderName);
  expect(missing).not.toContain(profile.firstName);
  expect(missing).not.toContain(profile.lastName);
  expect(missing).not.toContain("download-resume");
  const authored = await render(StandardResume, {
    ...copy,
    profile: { ...profile, displayName: "Résumé identity" },
  });
  const { document } = new JSDOM(authored).window;
  expect(document.querySelector("h1")?.textContent?.trim()).toBe(
    "Résumé identity"
  );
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

test("section order controls the two HTML columns and the profile photo toggle is respected", async () => {
  const html = await render(StandardResume, {
    ...copy,
    profile: {
      ...profile,
      displayName: "Test Author",
      showProfilePhoto: false,
      sectionOrder: [
        "skills",
        "projects",
        "certificates",
        "professional",
        "projects",
      ],
      skills: [{ type: "Languages", items: ["Japanese"] }],
      projects: [{ title: "My project" }],
      certificates: [{ title: "Credential", issuer: "Issuer" }],
      experiences: [
        {
          title: "Company",
          roles: [{ title: "Engineer", description: ["Built a website"] }],
        },
      ],
    },
  });
  const { document } = new JSDOM(html).window;
  expect(document.querySelector("#resume-portrait")).toBeNull();
  expect(
    Array.from(document.querySelectorAll("h2"), (heading) => heading.id)
  ).toEqual([
    "projects-heading",
    "professional-heading",
    "skills-heading",
    "certificates-heading",
  ]);
  expect(document.querySelector("h4")?.textContent?.trim()).toBe("Engineer");
  expect(document.querySelector("li")?.textContent).toContain(
    "Built a website"
  );
  expect(document.body.textContent).toContain("Issuer");
});

test("only web page URLs are linked from project and contact fields", async () => {
  const html = await render(StandardResume, {
    ...copy,
    profile: {
      ...profile,
      contact: { homepage: "javascript:alert(1)" },
      projects: [
        { title: "A project", url: "https://example.org/project" },
        { title: "Invalid URL", url: "javascript:alert(1)" },
      ],
    },
  });
  const { document } = new JSDOM(html).window;
  expect(
    Array.from(document.querySelectorAll("a"), (link) => link.href)
  ).toEqual(["https://example.org/project"]);
  expect(document.body.textContent).toContain("Invalid URL");
});
