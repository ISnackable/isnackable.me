import {
  archiveRateLimit,
  type BotAllowlist,
  filesApiBots,
} from "@repo/security/bots";
import { makeZip } from "client-zip";
import { FilesError, filesErrorCode } from "../contracts/errors";
import { archiveByteLimit, archiveEntryLimit } from "../contracts/limits";
import {
  isPublishedFile,
  listFolderEntries,
  type PublishedEntry,
  type PublishedFile,
  resolveEntry,
} from "./access";
import { openPublishedDrive, type PublishedDrive } from "./connection";
import { fetchFile } from "./content";
import { contentRequestLimit, graphRequestLimit } from "./graph";
import { attachment, jsonError, noStore, readArchivePaths } from "./http";

// Leave 1,000 of the 10,000 Workers Paid subrequests for Redis, OAuth and Arcjet.
const archiveRequestBudget = 9000;
// Recheck the path, allow a missing download URL, then follow approved redirects.
const fileRequestCost = 2 * graphRequestLimit + contentRequestLimit;

interface ArchivePlan {
  readonly drive: PublishedDrive;
  readonly entries: Map<string, PublishedEntry>;
  remainingBytes: number;
  remainingPages: number;
  remainingRequests: number;
  readonly signal: AbortSignal;
}

function reserveRequests(plan: ArchivePlan, count: number) {
  if (plan.remainingRequests < count) {
    throw new FilesError("archive-limit");
  }
  plan.remainingRequests -= count;
}

function sharedParent(roots: readonly PublishedEntry[]) {
  let base = roots[0].entry.path.slice(0, -1);
  for (const { entry } of roots.slice(1)) {
    const parent = entry.path.slice(0, -1);
    const firstDifference = base.findIndex(
      (segment, index) => segment !== parent[index]
    );
    if (firstDifference >= 0) {
      base = base.slice(0, firstDifference);
    }
  }
  return base;
}

type ZipEntry = {
  readonly lastModified?: Date;
  readonly name: string;
} & (
  | { readonly input: ReadableStream<Uint8Array> }
  | { readonly input?: never }
);

async function archiveFile(
  file: PublishedFile,
  drive: PublishedDrive,
  signal: AbortSignal
) {
  let verified: PublishedEntry;
  try {
    verified = await resolveEntry(drive, file.entry.path, {
      download: true,
      signal,
    });
  } catch (error) {
    if (filesErrorCode(error) === "missing") {
      return null;
    }
    throw error;
  }
  if (!isPublishedFile(verified) || verified.id !== file.id) {
    return null;
  }
  const response = await fetchFile(drive, verified, { signal });
  if (!(response.ok && response.body)) {
    await response.body?.cancel();
    throw new FilesError("unavailable");
  }
  return response.body;
}

async function planArchiveEntry(allowed: PublishedEntry, plan: ArchivePlan) {
  const { entry } = allowed;
  const { drive, entries, signal } = plan;
  signal.throwIfAborted();
  const key = entry.path.join("/");
  if (entries.has(key)) {
    return;
  }
  if (entries.size >= archiveEntryLimit) {
    throw new FilesError("archive-limit");
  }
  entries.set(key, allowed);
  if (isPublishedFile(allowed)) {
    reserveRequests(plan, fileRequestCost);
    plan.remainingBytes -= entry.size ?? 0;
    if (plan.remainingBytes < 0) {
      throw new FilesError("archive-limit");
    }
    return;
  }

  let nextLink: string | undefined;
  do {
    signal.throwIfAborted();
    if (plan.remainingPages === 0) {
      throw new FilesError("archive-limit");
    }
    plan.remainingPages -= 1;
    reserveRequests(plan, graphRequestLimit);
    // biome-ignore lint/performance/noAwaitInLoops: Graph returns the next page URL with each page.
    const page = await listFolderEntries(
      drive,
      { id: allowed.id, path: entry.path },
      nextLink,
      signal
    );
    for (const child of page.entries) {
      // biome-ignore lint/performance/noAwaitInLoops: Traverse folders sequentially to bound Graph requests.
      await planArchiveEntry(child, plan);
    }
    nextLink = page.nextLink;
  } while (nextLink);
}

async function* zipEntries(
  plan: ArchivePlan,
  base: readonly string[]
): AsyncGenerator<ZipEntry> {
  const { drive, entries, signal } = plan;
  let remainingBytes = archiveByteLimit;
  for (const allowed of entries.values()) {
    signal.throwIfAborted();
    const { entry } = allowed;
    const name = entry.path.slice(base.length).join("/");
    const lastModified =
      entry.modifiedAt && Number.isFinite(Date.parse(entry.modifiedAt))
        ? new Date(entry.modifiedAt)
        : undefined;
    if (isPublishedFile(allowed)) {
      // biome-ignore lint/performance/noAwaitInLoops: Stream each file before opening the next one.
      const input = await archiveFile(allowed, drive, signal);
      if (input) {
        // Metadata can be missing or change between planning and streaming.
        const boundedInput = input.pipeThrough(
          new TransformStream<Uint8Array, Uint8Array>({
            transform(chunk, controller) {
              remainingBytes -= chunk.byteLength;
              if (remainingBytes < 0) {
                throw new FilesError("archive-limit");
              }
              controller.enqueue(chunk);
            },
          })
        );
        yield { input: boundedInput, lastModified, name };
      }
    } else if (name) {
      yield { lastModified, name: `${name}/` };
    }
  }
}

async function archiveResponse(
  paths: readonly string[][],
  signal: AbortSignal
) {
  signal.throwIfAborted();
  const drive = await openPublishedDrive();
  const plan: ArchivePlan = {
    drive,
    entries: new Map(),
    remainingBytes: archiveByteLimit,
    remainingPages: archiveEntryLimit,
    remainingRequests: archiveRequestBudget,
    signal,
  };
  const roots: PublishedEntry[] = [];
  for (const path of paths) {
    signal.throwIfAborted();
    reserveRequests(plan, graphRequestLimit);
    // biome-ignore lint/performance/noAwaitInLoops: Bound Graph concurrency for user-selected paths.
    roots.push(await resolveEntry(drive, path, { signal }));
  }
  const base = sharedParent(roots);
  const name =
    roots.length === 1 && roots[0].entry.kind === "folder"
      ? roots[0].entry.name
      : base.at(-1);
  // Check traversal and known file sizes before returning attachment headers.
  for (const root of roots) {
    // biome-ignore lint/performance/noAwaitInLoops: Share one work limit across all roots.
    await planArchiveEntry(root, plan);
  }
  const body = makeZip(zipEntries(plan, base));
  return new Response(body, {
    headers: {
      ...noStore,
      "Content-Disposition": attachment(`${name || "OneDrive"}.zip`),
      "Content-Type": "application/zip",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}

export async function serveArchiveRequest(
  request: Request,
  secure: (
    allow: BotAllowlist,
    request: Request,
    limit: { requestsPerMinute: number }
  ) => Promise<Response | undefined>
) {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  // Browsers can send Origin: null on same-origin forms under no-referrer.
  if (
    (fetchSite && fetchSite !== "same-origin") ||
    (origin &&
      origin !== new URL(request.url).origin &&
      !(origin === "null" && fetchSite === "same-origin"))
  ) {
    return new Response(null, { headers: noStore, status: 403 });
  }

  const denied = await secure(filesApiBots, request, archiveRateLimit);
  if (denied) {
    return denied;
  }

  try {
    return await archiveResponse(
      await readArchivePaths(request),
      request.signal
    );
  } catch (error) {
    return jsonError(error);
  }
}
