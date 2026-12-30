import {
  codeFixture,
  localizedSlug,
  localizedTitles,
  moduleFixtures,
} from "../../apps/web/__tests__/fixtures/cms-modules.ts";
import { webOrigin, webPort } from "./browser-servers.mjs";
import { filesBindings, filesFetch } from "./files-services.mjs";
import { createWorker } from "./local-worker.mjs";
import { draftResumePdf, draftTitle, previewToken } from "./preview.mjs";

const bindings = {
  ...filesBindings,
  SANITY_API_READ_TOKEN: previewToken,
  ...Object.fromEntries(
    Object.entries(process.env).filter(([key]) => key.startsWith("GISCUS_"))
  ),
};

// Article HTML embeds settings in its projection. Share cards fetch them separately.
const settings = {
  title: "Portfolio",
  githubUrl: "https://github.com/example",
};
const settingsFilter = '*[_type == "settings"';

function outbound(request) {
  const { hostname } = new URL(request.url);

  if (hostname === "github-contributions-api.jogruber.de") {
    const y = Number(new URL(request.url).searchParams.get("y"));
    // Keep the peak in the visible 37 weeks, including across New Year.
    const date = new Date(Math.min(Date.now(), Date.UTC(y, 11, 31)));
    return Response.json({
      contributions: [
        { date: date.toISOString().slice(0, 10), count: 2, level: 2 },
      ],
      total: { [y]: 2 },
    });
  }
  return hostname.endsWith(".sanity.io")
    ? sanityFetch(request)
    : filesFetch(request);
}

function articleContent(slug) {
  if (slug === "test-languages") {
    return [
      ["mysql", "SELECT 1;"],
      ["php", "<?php echo 42;"],
      ["groq", '*[_type == "post"]'],
      ["tsx", "const example = <p>Hello</p>;"],
      ["unknown", "<script>alert(1)</script>"],
    ].map(([language, code]) => ({
      _type: "code",
      _key: language,
      language,
      code,
    }));
  }
  const [note, gallery, quote, accordion] = moduleFixtures;
  return [
    { ...note, attributes: { uid: "reader-note", hidden: false } },
    { ...gallery, columns: 3, images: [] },
    quote,
    accordion,
    codeFixture,
  ];
}

function draftResult(query, param) {
  if (query?.includes('"posts":') && query.includes('"total":')) {
    return { posts: [], tags: [], total: 0 };
  }
  if (query?.includes('_type == "project"') && query.includes('"total":')) {
    return { items: [], total: 0 };
  }
  if (param("route")) {
    return {
      _type: "page",
      _id: `page-${param("route")}-${param("locale")}`,
      route: param("route"),
      language: param("locale"),
      title: draftTitle,
    };
  }
  if (param("slug")) {
    return null;
  }
  return param("locale") ? [] : null;
}

async function sanityFetch(request) {
  const url = new URL(request.url);
  const body = request.method === "POST" ? await request.clone().json() : null;
  const variables = body?.params;
  const query = body?.query ?? url.searchParams.get("query");
  const param = (name) =>
    variables?.[name] ?? JSON.parse(url.searchParams.get(`$${name}`) ?? "null");
  if (param("secret")) {
    return Response.json({
      result: {
        private: {
          _id: "fixture-preview-secret",
          _updatedAt: new Date().toISOString(),
          secret: "local-preview-fixture",
          studioUrl: `${webOrigin}/studio`,
        },
      },
    });
  }
  const isFixtureDraft =
    !process.env.SANITY_API_READ_TOKEN &&
    url.searchParams.get("perspective") === "drafts";
  if (query?.trimStart().startsWith(settingsFilter)) {
    return Response.json({
      ms: 1,
      syncTags: ["s1:settings"],
      result: settings,
    });
  }
  const slug = param("slug");
  if (
    slug === "__upgrade-regression-missing__" ||
    slug === "no-such-preview-fixture"
  ) {
    return Response.json({ ms: 1, syncTags: ["s1:missing"], result: null });
  }
  if (
    [
      "test-module-fixture",
      "test-languages",
      localizedSlug,
      "test-missing-tags",
    ].includes(slug)
  ) {
    const title = localizedTitles[param("locale")] ?? "Module tests";
    const syncTags = ["s1:post/+"];
    if (query.includes("authors[]->")) {
      syncTags.push("s1:author", "s1:translations");
    }
    if (query.includes(settingsFilter)) {
      syncTags.push("s1:settings");
    }
    if (query.includes('"legalLinks":')) {
      syncTags.push("s1:legal");
    }
    return Response.json({
      ms: 1,
      syncTags: slug === "test-missing-tags" ? undefined : syncTags,
      result: {
        _id: "test-module-fixture",
        _type: "post",
        title: isFixtureDraft ? draftTitle : title,
        settings,
        legalLinks: [],
        commentsEnabled: true,
        slug,
        translations: [],
        seo: { title },
        content: articleContent(slug),
      },
    });
  }

  if (
    url.searchParams.get("perspective") === "drafts" &&
    param("locale") === "en" &&
    query?.includes('_type == "resume"')
  ) {
    return Response.json({
      ms: 1,
      result: {
        _id: "drafts.resume-en",
        firstName: "Test",
        lastName: "Author",
        displayName: draftTitle,
        pdf: { url: draftResumePdf, mimeType: "application/pdf" },
      },
    });
  }

  if (isFixtureDraft) {
    return Response.json({ ms: 1, result: draftResult(query, param) });
  }
  const headers = new Headers(request.headers);
  if (!process.env.SANITY_API_READ_TOKEN) {
    headers.delete("authorization");
  }
  return fetch(request.url, {
    method: request.method,
    headers,
    body: request.method === "POST" ? await request.arrayBuffer() : undefined,
  });
}

const server = await createWorker({ outbound, port: webPort, bindings });
await server.ready;
console.log(`Test worker ready at ${webOrigin}`);
