import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Miniflare } from "miniflare";
import { hostname as host, webOrigin, webPort } from "./browser-servers.mjs";
import { codeFixture, localizedSlug, moduleFixtures } from "./cms-modules.ts";
import { filesBindings, filesFetch } from "./files-services.mjs";
import { draftTitle, previewToken } from "./preview.mjs";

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
  PUBLIC_WEB_URL: webOrigin,
  SANITY_API_READ_TOKEN: previewToken,
  ...Object.fromEntries(
    Object.entries(process.env).filter(([key]) => key.startsWith("GISCUS_"))
  ),
};

function outbound(request) {
  const { hostname } = new URL(request.url);

  if (hostname === "github-contributions-api.jogruber.de") {
    const y = Number(new URL(request.url).searchParams.get("y"));
    const date = new Date(Date.UTC(y, 0, 1));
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

async function sanityFetch(request) {
  const url = new URL(request.url);
  const variables =
    request.method === "POST" ? (await request.clone().json()).params : null;
  const param = (name) =>
    variables?.[name] ?? JSON.parse(url.searchParams.get(`$${name}`) ?? "null");
  const isFixtureDraft =
    !process.env.SANITY_API_READ_TOKEN &&
    url.searchParams.get("perspective") === "drafts";
  const slug = param("slug");
  if (slug === "test-module-fixture" || slug === localizedSlug) {
    const [note, gallery, quote, accordion] = moduleFixtures;
    return Response.json({
      ms: 1,
      result: {
        _id: "test-module-fixture",
        _type: "post",
        title: isFixtureDraft ? draftTitle : "Module tests",
        commentsEnabled: true,
        slug,
        translations: [],
        seo: { title: "Module tests" },
        content: [
          { ...note, attributes: { uid: "reader-note", hidden: false } },
          { ...gallery, columns: 3, images: [] },
          quote,
          accordion,
          codeFixture,
        ],
      },
    });
  }

  if (isFixtureDraft) {
    const result =
      param("route") === "projects"
        ? {
            _type: "page",
            _id: "projects",
            route: "projects",
            language: "en",
            title: draftTitle,
          }
        : param("locale")
          ? []
          : null;
    return Response.json({ ms: 1, result });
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
