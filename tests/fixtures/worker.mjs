import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Miniflare } from "miniflare";
import {
  codeFixture,
  localizedSlug,
  localizedTitles,
  moduleFixtures,
} from "../../apps/web/__tests__/fixtures/cms-modules.ts";
import { hostname as host, webOrigin, webPort } from "./browser-servers.mjs";
import { filesBindings, filesFetch } from "./files-services.mjs";
import { draftResumePdf, draftTitle, previewToken } from "./preview.mjs";

const root = path.resolve("apps/web/dist/server");
const config = JSON.parse(
  await readFile(path.join(root, "wrangler.json"), "utf8")
);
const files = await readdir(root, { recursive: true });
const modules = Object.fromEntries(
  await Promise.all(
    files
      .filter((file) => file.endsWith(".mjs") || file.endsWith(".wasm"))
      .map(async (file) => [
        file,
        {
          type: file.endsWith(".wasm") ? "wasm" : "esm",
          contents: await readFile(path.join(root, file)),
        },
      ])
  )
);
const bindings = {
  ...filesBindings,
  SANITY_API_READ_TOKEN: previewToken,
  ...Object.fromEntries(
    Object.entries(process.env).filter(([key]) => key.startsWith("GISCUS_"))
  ),
};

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
  const slug = param("slug");
  if (
    [
      "test-module-fixture",
      "test-languages",
      localizedSlug,
      "test-missing-tags",
    ].includes(slug)
  ) {
    const title = localizedTitles[param("locale")] ?? "Module tests";
    const article = query.includes("authors[]->");
    return Response.json({
      ms: 1,
      syncTags:
        slug === "test-missing-tags"
          ? undefined
          : article
            ? ["s1:post/+", "s1:author", "s1:translations"]
            : ["s1:post/+"],
      result: {
        _id: "test-module-fixture",
        _type: "post",
        title: isFixtureDraft ? draftTitle : title,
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

const server = new Miniflare({
  host,
  port: webPort,
  workers: [
    {
      config: {
        name: config.name,
        compatibilityDate: config.compatibility_date,
        compatibilityFlags: config.compatibility_flags,
        manifest: { mainModule: config.main, modulesRoot: root, modules },
        assets: {
          directory: path.resolve(root, config.assets.directory),
          htmlHandling: config.assets.html_handling,
          hasUserWorker: true,
        },
        env: {
          ASSETS: { type: "assets" },
          ...Object.fromEntries(
            Object.entries(bindings).map(([key, value]) => [
              key,
              { type: "text", value },
            ])
          ),
        },
      },
      dev: { outboundService: { type: "fetcher", handler: outbound } },
    },
  ],
});
await server.ready;
console.log(`Test worker ready at ${webOrigin}`);
