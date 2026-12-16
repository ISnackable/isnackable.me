// @vitest-environment node

import { formatFileSize } from "@repo/design-system/components/extend/file-format";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  archiveByteLimit,
  archiveEntryLimit,
  archiveSelectionLimit,
} from "../contracts/limits";
import {
  browseHref,
  filesApiHref,
  filesPathname,
  readFilePath,
} from "../contracts/paths";
import { previewType, shortcutUrl } from "../contracts/preview";
import type { BrowsePage } from "../contracts/types";
import { resolveEntry } from "../server/access";
import { serveArchiveRequest } from "../server/archive";
import { serveBrowseRequest } from "../server/browse";
import { saveDriveConnection } from "../server/connection";
import { serveFileRequest } from "../server/content";
import { readCursor, sealCursor } from "../server/cursor";
import type { GraphItem } from "../server/graph";
import { readArchivePaths } from "../server/http";
import { filesNetwork } from "./fixtures/files-network";
import { filesTokenCache } from "./fixtures/files-token-cache.mjs";

const drive = {
  accessToken: () => "fixture-access-token",
  connectionId: "760779e6-ee5d-4149-9c24-d896ca371115",
  contentHosts: new Set(["content.fixture.test"]),
  driveId: "fixture-drive",
  rootId: "public-root",
  rootPath: ["Public", "Shared"],
};
let network: ReturnType<typeof filesNetwork>;
const secure = vi.fn<Parameters<typeof serveArchiveRequest>[1]>();
const waitUntil = vi.fn<(work: Promise<void>) => void>();
const GET = (request: Request) => serveBrowseRequest(request, waitUntil);
const downloadArchive = (request: Request) =>
  serveArchiveRequest(request, secure);

vi.mock("../contracts/limits", async (load) => ({
  ...(await load<typeof import("../contracts/limits")>()),
  archiveByteLimit: 32,
}));

function folder(
  id: string,
  parent: string,
  parentPath: string,
  name = id
): GraphItem {
  return {
    folder: {},
    id,
    name,
    parentReference: {
      driveId: drive.driveId,
      id: parent,
      path: `/drive/root:/${parentPath}`,
    },
  };
}

function browse(...path: string[]) {
  return new Request(
    new URL(filesApiHref("browse", path), "https://files.example.test")
  );
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  network = filesNetwork("Public/Shared");
  vi.stubGlobal("fetch", network.fetch);
  await saveDriveConnection({
    ...filesTokenCache(drive.accessToken()),
    connectionId: drive.connectionId,
    contentHost: "content.fixture.test",
    driveId: drive.driveId,
    rootId: drive.rootId,
    rootPath: drive.rootPath,
  });
  secure.mockReset().mockResolvedValue(undefined);
  waitUntil.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test.each([
  ["en", "1.5"],
  ["ja", "1.5"],
  ["zh", "1.5"],
  ["de", "1,5"],
])(
  "uses consistent byte units with a localized number in %s",
  (locale, decimal) => {
    const sizes = [0, 1500, 1_500_000, 1_500_000_000, 1_500_000_000_000];

    expect(sizes.map((size) => formatFileSize(size, locale))).toEqual([
      "0\u00a0B",
      `${decimal}\u00a0kB`,
      `${decimal}\u00a0MB`,
      `${decimal}\u00a0GB`,
      `${decimal}\u00a0TB`,
    ]);
  }
);

test("filename links encode spaces, Unicode, and literal percent and hash characters exactly once", () => {
  const path = ["資料", "50% #1 + text.txt"];
  const href = browseHref("ja", path);
  const api = new URL(
    filesApiHref("content", path),
    "https://files.example.test"
  );
  expect(href).toBe(
    "/ja/files/%E8%B3%87%E6%96%99/50%25%20%231%20%2B%20text.txt"
  );
  expect(readFilePath(api.searchParams.get("path"))).toEqual(path);
  expect(filesPathname(href)).toEqual(path);
  expect(filesPathname("/en/files/100%25/literal%252F.txt")).toEqual([
    "100%",
    "literal%2F.txt",
  ]);
  expect(filesPathname("/en/files/encoded%2Fslash.txt")).toBeNull();
  expect(readFilePath("literal%2F.txt")).toEqual(["literal%2F.txt"]);
});

test.each(["..", "a//b", "a/../b", "/absolute", ".PASSWORD", "a\\b"])(
  "rejects unsafe path %s",
  (path) => {
    expect(readFilePath(path)).toBeNull();
  }
);

test("archive requests accept the full selection limit with long Unicode paths", async () => {
  const folderName = "界".repeat(255);
  const pathPrefix = [folderName, folderName, folderName];
  const paths = Array.from({ length: archiveSelectionLimit }, (_, index) => [
    ...pathPrefix,
    `${"文".repeat(252)}${String(index).padStart(3, "0")}`,
  ]);
  const form = new URLSearchParams(
    paths.map((path) => ["path", path.join("/")])
  );
  const request = new Request("https://files.example.test/api/files/archive", {
    body: form.toString(),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    method: "POST",
  });
  await expect(readArchivePaths(request)).resolves.toEqual(paths);
});

test("rate limited archive requests stop before reading paths or calling Graph", async () => {
  secure.mockResolvedValue(
    Response.json({ error: "rate-limited" }, { status: 429 })
  );
  const request = new Request("https://files.example.test/api/files/archive", {
    method: "POST",
    body: new URLSearchParams({ path: "Documents" }),
  });

  const response = await downloadArchive(request);

  expect(secure).toHaveBeenCalledExactlyOnceWith(
    ["CATEGORY:PREVIEW"],
    request,
    {
      requestsPerMinute: 5,
    }
  );
  expect(response.status).toBe(429);
  expect(request.bodyUsed).toBe(false);
  expect(network.requests).toHaveLength(0);
});

test.each([
  ["Origin", "https://other.test"],
  ["Sec-Fetch-Site", "cross-site"],
  ["Origin", "null"],
])(
  "rejects untrusted archive submissions with %s set to %s",
  async (name, value) => {
    const response = await downloadArchive(
      new Request("https://files.example.test/api/files/archive", {
        body: new URLSearchParams({ path: "Documents" }),
        headers: { [name]: value },
        method: "POST",
      })
    );
    expect(response.status).toBe(403);
    expect(secure).not.toHaveBeenCalled();
    expect(network.requests).toHaveLength(0);
  }
);

function archiveRequest() {
  return new Request("https://files.example.test/api/files/archive", {
    body: new URLSearchParams({ path: "Documents" }),
    method: "POST",
  });
}

const documents = folder(
  "documents",
  drive.rootId,
  "Public/Shared",
  "Documents"
);
const childrenUrl =
  "https://graph.microsoft.com/v1.0/drives/fixture-drive/items/documents/children";

function archiveFileItem(index: number): GraphItem {
  return {
    file: {},
    id: `file-${index}`,
    name: `file-${index}.txt`,
    parentReference: {
      driveId: drive.driveId,
      id: documents.id,
      path: "/drive/root:/Public/Shared/Documents",
    },
  };
}

test.each([
  [4999, 200, 5],
  [799, 1, 693],
])(
  "refuses %i files in pages of %i before attachment headers or file reads",
  async (count, pageSize, expectedRequests) => {
    network.enqueue(Response.json(documents));
    for (let offset = 0; offset < count; offset += pageSize) {
      const first = offset;
      const next = first + pageSize;
      network.enqueue(() =>
        Response.json({
          "@odata.nextLink":
            next < count ? `${childrenUrl}?$skiptoken=${next}` : undefined,
          value: Array.from(
            { length: Math.min(pageSize, count - first) },
            (_, i) => archiveFileItem(first + i)
          ),
        })
      );
    }

    const response = await downloadArchive(archiveRequest());
    expect(response.status).toBe(413);
    expect(response.headers.get("Content-Disposition")).toBeNull();
    await expect(response.json()).resolves.toEqual({ error: "archive-limit" });
    expect(network.requests).toHaveLength(expectedRequests);
    expect(
      network.requests
        .slice(1)
        .every((request) => request.url.startsWith(childrenUrl))
    ).toBe(true);
  }
);

test("ZIP planning bounds token refreshes when Graph repeatedly rejects new credentials", async () => {
  const expired = () => new Response(null, { status: 401 });
  const renewed = (token: string) =>
    Response.json({
      access_token: token,
      expires_in: 3600,
      scope: "https://graph.microsoft.com/Files.Read",
      token_type: "Bearer",
    });
  network.enqueue(
    expired(),
    renewed("one"),
    Response.json(documents),
    expired(),
    renewed("two"),
    Response.json({
      "@odata.nextLink": `${childrenUrl}?$skiptoken=1`,
      value: [],
    }),
    expired()
  );
  const response = await downloadArchive(archiveRequest());
  expect(response.status).toBe(503);
  expect(response.headers.has("Content-Disposition")).toBe(false);
  expect(network.requests).toHaveLength(7);
  expect(
    network.requests
      .map((r) => new URL(r.url).hostname)
      .filter((h) => h === "login.microsoftonline.com")
  ).toHaveLength(2);
});

test("an archive rechecks the file and follows approved redirects if the download URL is absent", async () => {
  const file = archiveFileItem(1);
  const host = "https://content.fixture.test";
  network.enqueue(
    Response.json(documents),
    Response.json({ value: [file] }),
    Response.json(file),
    Response.redirect(`${host}/lookup`),
    Response.redirect(`${host}/first`),
    Response.redirect(`${host}/second`),
    Response.redirect(`${host}/bytes`),
    new Response("verified")
  );
  const response = await downloadArchive(archiveRequest());
  expect(response.status).toBe(200);
  const archive = Buffer.from(await response.arrayBuffer());
  expect(archive.indexOf("Documents/file-1.txt")).toBeGreaterThan(0);
  expect(archive.indexOf("verified")).toBeGreaterThan(0);
  expect(
    network.requests.map((request) => new URL(request.url).pathname)
  ).toEqual([
    "/v1.0/drives/fixture-drive/items/public-root:/Documents",
    "/v1.0/drives/fixture-drive/items/documents/children",
    "/v1.0/drives/fixture-drive/items/public-root:/Documents/file-1.txt",
    "/v1.0/drives/fixture-drive/items/file-1/content",
    "/lookup",
    "/first",
    "/second",
    "/bytes",
  ]);
  expect(
    network.requests
      .slice(4)
      .some((request) => request.headers.has("Authorization"))
  ).toBe(false);
});

test("an oversized nested folder fails before the server starts streaming a ZIP", async () => {
  network.enqueue(
    Response.json(documents),
    Response.json({
      value: [
        folder("nested", "documents", "Public/Shared/Documents", "Nested"),
      ],
    }),
    Response.json({
      value: Array.from({ length: archiveEntryLimit }, (_, index) => ({
        file: {},
        id: `file-${index}`,
        name: `file-${index}.txt`,
        parentReference: {
          driveId: drive.driveId,
          id: "nested",
          path: "/drive/root:/Public/Shared/Documents/Nested",
        },
      })),
    })
  );

  const response = await downloadArchive(
    new Request("https://files.example.test/api/files/archive", {
      body: new URLSearchParams({ path: "Documents" }),
      headers: {
        Origin: "https://files.example.test",
        "Sec-Fetch-Site": "same-origin",
      },
      method: "POST",
    })
  );
  expect(response.status).toBe(413);
  expect(response.headers.get("Content-Disposition")).toBeNull();
  await expect(response.json()).resolves.toEqual({ error: "archive-limit" });
  expect(network.requests).toHaveLength(3);
});

test("an archive above the combined file size limit returns 413 before fetching content", async () => {
  const files = ["First.txt", "Second.txt"].map((name) => ({
    file: {},
    id: name,
    name,
    parentReference: {
      driveId: drive.driveId,
      id: documents.id,
      path: "/drive/root:/Public/Shared/Documents",
    },
    size: archiveByteLimit / 2 + 1,
  }));
  network.enqueue(Response.json(documents), Response.json({ value: files }));

  const response = await downloadArchive(archiveRequest());

  expect(response.status).toBe(413);
  expect(response.headers.get("Content-Disposition")).toBeNull();
  await expect(response.json()).resolves.toEqual({ error: "archive-limit" });
  expect(network.requests).toHaveLength(2);
});

function sizeBoundedArchive(lastBody: ReadableStream<Uint8Array>) {
  const fileSize = archiveByteLimit / 2;
  const files = ["First.txt", "Second.txt"].map((name) => ({
    "@microsoft.graph.downloadUrl": `https://content.fixture.test/${name}`,
    file: {},
    id: name,
    name,
    parentReference: {
      driveId: drive.driveId,
      id: documents.id,
      path: "/drive/root:/Public/Shared/Documents",
    },
    size: fileSize,
  }));
  network.enqueue(
    Response.json(documents),
    Response.json({ value: files }),
    Response.json(files[0]),
    new Response(new Uint8Array(fileSize)),
    Response.json(files[1]),
    new Response(lastBody)
  );
  return downloadArchive(archiveRequest());
}

test("an archive can stream exactly its combined byte limit", async () => {
  const response = await sizeBoundedArchive(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(archiveByteLimit / 2));
        controller.close();
      },
    })
  );
  expect(response.status).toBe(200);
  const zip = Buffer.from(await response.arrayBuffer());
  expect(zip.toString("ascii", 0, 2)).toBe("PK");
  expect(zip.indexOf("Second.txt")).toBeGreaterThan(0);
});

test("an archive cancels the stream if a verified file grows by one byte", async () => {
  const cancel = vi.fn();
  const response = await sizeBoundedArchive(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(archiveByteLimit / 2 + 1));
      },
      cancel,
    })
  );
  expect(response.status).toBe(200);
  await expect(response.arrayBuffer()).rejects.toThrow("archive-limit");
  expect(cancel).toHaveBeenCalledOnce();
});

test.each([
  ["Public", 200, { entries: [{ name: "Docs" }], kind: "folder" }],
  ["Private", 503, { error: "unconfigured" }],
] as const)(
  "the root starts listing during verification and responds correctly under %s",
  async (parent, status, body) => {
    let reply: (response: Response) => void;
    network.enqueue(
      () =>
        new Promise<Response>((resolve) => {
          reply = resolve;
        }),
      () => {
        reply(Response.json(folder(drive.rootId, "parent", parent, "Shared")));
        return Response.json({
          value: [folder("docs", drive.rootId, "Public/Shared", "Docs")],
        });
      }
    );
    const response = await GET(browse());
    expect(new URL(network.requests[1].url).pathname).toBe(
      "/v1.0/drives/fixture-drive/items/public-root/children"
    );
    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject(body);
  }
);

test("a cold deep folder uses one lookup and one listing and returns only verified children", async () => {
  const nextLink =
    "https://graph.microsoft.com/v1.0/drives/fixture-drive/items/deep/children?$skiptoken=fixture";
  network.enqueue(
    Response.json(folder("deep", "docs", "Public/Shared/Docs", "Deep")),
    Response.json({
      "@odata.nextLink": nextLink,
      value: [
        folder("allowed", "deep", "Public/Shared/Docs/Deep"),
        folder("wrong-parent-id", "docs", "Public/Shared/Docs/Deep"),
        folder("wrong-parent-path", "deep", "Public/Shared/Docs/Other"),
        folder("password", "deep", "Public/Shared/Docs/Deep", ".password"),
        {
          ...folder("shortcut", "deep", "Public/Shared/Docs/Deep"),
          remoteItem: {},
        },
      ],
    })
  );

  const response = await GET(browse("Docs", "Deep"));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  const { entries, nextCursor } = await response.json();
  expect(entries).toEqual([
    { kind: "folder", name: "allowed", path: ["Docs", "Deep", "allowed"] },
  ]);
  expect(nextCursor).not.toContain("graph.microsoft.com");
  expect(readCursor(drive.connectionId, "deep", nextCursor)).toBe(nextLink);
  expect(network.requests.map(({ url }) => url.split("?")[0])).toEqual([
    "https://graph.microsoft.com/v1.0/drives/fixture-drive/items/public-root:/Docs/Deep",
    "https://graph.microsoft.com/v1.0/drives/fixture-drive/items/deep/children",
  ]);
});

test("a cold file lookup returns canonical metadata without asking for download credentials", async () => {
  const { folder: _folder, ...item } = folder(
    "file",
    "docs",
    "Public/Shared/Docs",
    "50% Ready.txt"
  );
  network.enqueue(Response.json({ ...item, file: {}, size: 123 }));

  const response = await GET(browse("docs", "50% ready.txt"));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    entry: {
      kind: "file",
      name: "50% Ready.txt",
      path: ["Docs", "50% Ready.txt"],
      size: 123,
    },
    kind: "file",
  });
  expect(network.requests).toHaveLength(1);
  expect(network.requests[0].url).not.toContain("downloadUrl");
});

function listingCommands(command: string) {
  return network.commands.filter(
    ([name, key]) => name === command && String(key).startsWith("files:browse:")
  );
}

test("repeat visits reuse only the verified first page for this connection", async () => {
  network.enqueue(
    Response.json(folder(drive.rootId, "parent", "Public", "Shared")),
    Response.json({
      value: [folder("docs", drive.rootId, "Public/Shared", "Docs")],
    })
  );
  const first = await GET(browse());
  expect(first.status).toBe(200);
  const page: BrowsePage = await first.json();
  const [, key, snapshot, ...options] = listingCommands("set")[0];
  expect(key).toContain(drive.connectionId);
  expect(JSON.parse(String(snapshot))).toEqual({
    freshUntil: Date.now() + 15_000,
    page,
  });
  expect(options).toEqual(expect.arrayContaining(["ex", 30, "nx"]));
  expect(await (await GET(browse())).json()).toEqual(page);
  expect(listingCommands("get").at(-1)?.[1]).toBe(key);
  expect(network.requests).toHaveLength(2);
  expect(listingCommands("set")).toHaveLength(1);
  expect(waitUntil).not.toHaveBeenCalled();
});

test("case variants share a Redis snapshot", async () => {
  network.enqueue(
    Response.json(folder("docs", drive.rootId, "Public/Shared", "Docs")),
    Response.json({ value: [] })
  );
  const first = await GET(browse("Docs"));
  expect(first.status).toBe(200);
  const page = await first.json();
  expect(page.entry.path).toEqual(["Docs"]);
  expect(network.requests).toHaveLength(2);
  const [, key] = listingCommands("set")[0];
  expect(await (await GET(browse("DOCS"))).json()).toEqual(page);
  expect(listingCommands("get").at(-1)?.[1]).toBe(key);
  expect(network.requests).toHaveLength(2);
});

test("cancelling one browse request leaves another request unaffected", async () => {
  const controller = new AbortController();
  const started = new Promise<void>((resolve) => {
    network.enqueue(
      (request) =>
        new Promise((_, reject) => {
          request.signal.addEventListener("abort", () =>
            reject(request.signal.reason)
          );
          resolve();
        }),
      Response.json(folder("docs", drive.rootId, "Public/Shared", "Docs")),
      Response.json({ value: [] })
    );
  });
  const cancelled = GET(
    new Request(browse("Docs").url, { signal: controller.signal })
  );
  await started;
  const remaining = GET(browse("docs"));
  controller.abort();
  expect((await cancelled).status).toBe(503);
  expect((await remaining).status).toBe(200);
  expect(listingCommands("set")).toHaveLength(1);
});

async function staleRoot() {
  network.enqueue(
    Response.json(folder(drive.rootId, "parent", "Public", "Shared")),
    Response.json({ value: [] })
  );
  const page: BrowsePage = await (await GET(browse())).json();
  vi.setSystemTime(Date.now() + 20_000);
  return page;
}

test("stale requests return the cached listing and share one background refresh", async () => {
  const cachedRoot = await staleRoot();
  const freshUntil = Date.now() - 5000;
  network.enqueue(
    Response.json(folder(drive.rootId, "parent", "Public", "Shared")),
    Response.json({
      value: [folder("docs", drive.rootId, "Public/Shared", "Docs")],
    })
  );
  const responses = await Promise.all([GET(browse()), GET(browse())]);
  await expect(
    Promise.all(responses.map((response) => response.json()))
  ).resolves.toEqual([cachedRoot, cachedRoot]);
  expect(waitUntil).toHaveBeenCalledTimes(2);
  await Promise.all(waitUntil.mock.calls.map(([work]) => work));
  const [initial, ...claims] = listingCommands("set");
  expect(claims).toHaveLength(2);
  expect(claims[0]).toEqual(claims[1]);
  expect(claims[0]).toEqual(expect.arrayContaining(["ex", 30, "nx"]));
  expect(network.requests).toHaveLength(4);
  const updates = network.commands.filter(([name]) => name === "eval");
  expect(updates).toHaveLength(1);
  expect(updates[0].slice(2, 5)).toEqual([1, initial[1], freshUntil]);
  expect(updates[0].at(-1)).toBe(30);
  expect(await (await GET(browse())).json()).toMatchObject({
    entries: [{ name: "Docs" }],
  });
  expect(network.requests).toHaveLength(4);
});

test("a refresh failure logs no private details and leaves the original expiration intact", async () => {
  const cachedRoot = await staleRoot();
  const warning = vi.spyOn(console, "warn");
  const unavailable = () => {
    throw new Error("Graph is offline: private location");
  };
  network.enqueue(unavailable, unavailable);
  expect(await (await GET(browse())).json()).toEqual(cachedRoot);
  await Promise.all(waitUntil.mock.calls.map(([work]) => work));
  expect(warning).toHaveBeenCalledExactlyOnceWith({
    operation: "files.browse.refresh",
    outcome: "failed",
    durationMs: expect.any(Number),
  });
  expect(network.commands.some(([name]) => name === "eval")).toBe(false);
  waitUntil.mockClear();
  vi.setSystemTime(Date.now() + 10_000);
  network.enqueue(unavailable, unavailable);
  const expired = await GET(browse());
  expect(expired.status).toBe(503);
  expect(waitUntil).not.toHaveBeenCalled();
});

test("Internet shortcuts preserve query parameters and reject active URLs", () => {
  expect(
    shortcutUrl("[InternetShortcut]\r\nURL=https://example.test/?a=b&c=d\r\n")
  ).toBe("https://example.test/?a=b&c=d");
  expect(shortcutUrl("URL=javascript:alert(1)")).toBeNull();
  expect(shortcutUrl("URL=https://user:pass@example.test")).toBeNull();
  expect(previewType("Page.URL").kind).toBe("link");
});

test("a file preview uses the signed URL from the metadata response", async () => {
  const location = "https://content.fixture.test/file/sample";
  const { folder: _folder, ...item } = folder(
    "sample",
    drive.rootId,
    "Public/Shared",
    "Sample.txt"
  );
  network.enqueue(
    Response.json({
      ...item,
      "@microsoft.graph.downloadUrl": location,
      file: {},
      size: 5,
    }),
    new Response("hello")
  );

  const url = new URL(
    filesApiHref("content", ["Sample.txt"], { preview: "1" }),
    "https://files.example.test"
  );
  const response = await serveFileRequest(new Request(url));
  expect(response.status).toBe(200);
  expect(await response.text()).toBe("hello");
  expect(network.requests).toHaveLength(2);
  const [metadata, content] = network.requests;
  expect(new URL(metadata.url).searchParams.get("select")).toContain(
    "@microsoft.graph.downloadUrl"
  );
  expect(content.url).toBe(location);
  expect(response.headers.has("location")).toBe(false);
});

function documentRequest(response: Response, preview: boolean) {
  const name = "Sample.pdf";
  const { folder: _folder, ...item } = folder(
    "sample",
    drive.rootId,
    "Public/Shared",
    name
  );
  network.enqueue(
    Response.json({
      ...item,
      "@microsoft.graph.downloadUrl": "https://content.fixture.test/sample",
      file: {},
      size: 10,
    }),
    response
  );
  const url = new URL(
    filesApiHref("content", [name], preview ? { preview: "1" } : undefined),
    "https://files.example.test"
  );
  return serveFileRequest(new Request(url));
}

test("an oversized document can still be downloaded when its preview is refused", async () => {
  const headers = { "Content-Length": String(25 * 1024 * 1024 + 1) };
  const preview = await documentRequest(new Response(null, { headers }), true);
  expect(preview.status).toBe(404);
  const download = await documentRequest(
    new Response(null, { headers }),
    false
  );
  expect(download.status).toBe(200);
  expect(download.headers.get("Content-Disposition")).toContain("attachment");
});

test("a streamed document preview is bounded when OneDrive omits the content length", async () => {
  const chunk = new Uint8Array(1024 * 1024);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let index = 0; index < 25; index += 1) {
        controller.enqueue(chunk);
      }
      controller.enqueue(new Uint8Array(1));
      controller.close();
    },
  });
  const preview = await documentRequest(new Response(body), true);
  expect(preview.status).toBe(200);
  await expect(preview.body?.pipeTo(new WritableStream())).rejects.toThrow(
    "unavailable"
  );
});

test.each([undefined, null])(
  "download falls back to Graph's content endpoint when metadata has no URL (%j)",
  async (downloadUrl) => {
    const { folder: _folder, ...item } = folder(
      "file-id",
      "docs",
      "Public/Shared/Docs",
      "Sample.txt"
    );
    const location = "https://content.fixture.test/file/sample";
    network.enqueue(
      Response.json({
        ...item,
        "@microsoft.graph.downloadUrl": downloadUrl,
        file: {},
        size: 10,
      }),
      Response.redirect(location),
      new Response("hello", {
        headers: { "Content-Range": "bytes 0-4/10" },
        status: 206,
      })
    );

    const url = new URL(
      filesApiHref("content", ["Docs", "Sample.txt"]),
      "https://files.example.test"
    );
    const response = await serveFileRequest(
      new Request(url, { headers: { Range: "bytes=0-4" } })
    );

    expect(response.status).toBe(206);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("content-range")).toBe("bytes 0-4/10");
    expect(await response.text()).toBe("hello");
    expect(network.requests).toHaveLength(3);
    const [metadata, download, content] = network.requests;
    expect(new URL(metadata.url).pathname).toBe(
      "/v1.0/drives/fixture-drive/items/public-root:/Docs/Sample.txt"
    );
    expect(new URL(download.url).pathname).toBe(
      "/v1.0/drives/fixture-drive/items/file-id/content"
    );
    expect(download.headers.get("authorization")).toBe(
      "Bearer fixture-access-token"
    );
    expect(download.redirect).toBe("manual");
    expect(content.url).toBe(location);
    const contentHeaders = content.headers;
    expect(contentHeaders.get("authorization")).toBeNull();
    expect(contentHeaders.get("range")).toBe("bytes=0-4");
  }
);

test.each([
  folder("docs", "root", "Private", "Docs"),
  folder("docs", "root", "Public/Shared-copy", "Docs"),
  folder("docs", "root", "Public/Shared/Elsewhere", "Docs"),
  { ...folder("docs", "root", "Public/Shared", "Docs"), remoteItem: {} },
  {
    ...folder("docs", "root", "Public/Shared", "Docs"),
    parentReference: {
      driveId: "different-drive",
      path: "/drive/root:/Public/Shared",
    },
  },
])("an unverified entry cannot be listed or resolved (%j)", async (item) => {
  network.enqueue(Response.json(item));
  await expect(resolveEntry(drive, ["Docs"])).rejects.toThrow("missing");
  expect(network.requests).toHaveLength(1);
});

test.each([
  folder("other-id", "parent", "Public", "Shared"),
  folder(drive.rootId, "parent", "Archive/Public", "Shared"),
])("rejects a moved or replaced publish folder (%j)", async (item) => {
  network.enqueue(Response.json(item));
  await expect(resolveEntry(drive, [])).rejects.toThrow("unconfigured");
  expect(network.requests).toHaveLength(1);
});

test("invalidates tampered, cross-folder, cross-connection, and expired cursors", () => {
  const now = 1_800_000_000_000;
  vi.setSystemTime(now);
  const id = drive.connectionId;
  const cursor = sealCursor(id, "folder", "https://graph.microsoft.com/next");
  expect(() => readCursor(id, "other", cursor)).toThrow("invalid-cursor");
  expect(() => readCursor("other", "folder", cursor)).toThrow("invalid-cursor");
  expect(() => readCursor(id, "folder", `z${cursor}`)).toThrow(
    "invalid-cursor"
  );
  vi.setSystemTime(now + 3_600_001);
  expect(() => readCursor(id, "folder", cursor)).toThrow("invalid-cursor");
});

test("the browse API rejects a cursor from another folder without reading its page", async () => {
  network.enqueue(
    Response.json(folder("docs", "root", "Public/Shared", "Docs"))
  );
  const url = new URL(browse("Docs").url);
  url.searchParams.set(
    "cursor",
    sealCursor(
      drive.connectionId,
      "elsewhere",
      "https://graph.microsoft.com/next"
    )
  );
  const response = await GET(new Request(url));
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: "invalid-cursor" });
  expect(network.requests).toHaveLength(1);
});

test("Office formats select their dedicated viewers, and active content is never an inline media type", () => {
  expect(previewType("Workbook.XLSX")).toMatchObject({
    format: "xlsx",
    kind: "document",
  });
  expect(previewType("page.html").kind).toBe("text");
  expect(previewType("drawing.svg").kind).toBe("unknown");
});
