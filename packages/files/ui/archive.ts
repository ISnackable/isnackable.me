import { downloadZip } from "client-zip";
import { FilesError } from "../contracts/errors";
import {
  archiveByteLimit,
  archiveEntryLimit,
  archiveSelectionLimit,
} from "../contracts/limits";
import { filesApiHref, isFilePath } from "../contracts/paths";
import type { BrowsePage, FileEntry } from "../contracts/types";
import { fetchFilesJson } from "./client";

export type ArchiveItem = Pick<
  FileEntry,
  "kind" | "modifiedAt" | "path" | "size"
>;

function validEntry(item: ArchiveItem, parent: readonly string[]) {
  const { path } = item;
  return (
    isFilePath(path) &&
    path.length === parent.length + 1 &&
    parent.every((segment, index) => path[index] === segment)
  );
}

async function listFolders(
  entries: Map<string, ArchiveItem>,
  signal: AbortSignal,
  add: (child: FileEntry, parent: readonly string[]) => void
) {
  let pages = 0;
  // Map iteration includes new children, so each folder is listed once.
  for (const item of entries.values()) {
    if (item.kind !== "folder") {
      continue;
    }
    let cursor: string | null = null;
    do {
      signal.throwIfAborted();
      pages += 1;
      if (pages > archiveEntryLimit) {
        throw new FilesError("archive-limit");
      }
      const url = filesApiHref("browse", item.path, cursor ? { cursor } : {});
      // biome-ignore lint/performance/noAwaitInLoops: Each page supplies the next signed cursor.
      const page: BrowsePage = await fetchFilesJson<BrowsePage>(url, signal);
      if (page.kind !== "folder") {
        throw new FilesError("missing");
      }
      for (const child of page.entries) {
        add(child, item.path);
      }
      cursor = page.nextCursor;
    } while (cursor);
  }
}

async function planArchive(roots: readonly ArchiveItem[], signal: AbortSignal) {
  if (!roots.length || roots.length > archiveSelectionLimit) {
    throw new FilesError("archive-limit");
  }
  const parent = roots[0].path.slice(0, -1);
  const entries = new Map<string, ArchiveItem>();
  let bytes = 0;

  function add(item: ArchiveItem, folder: readonly string[]) {
    const { path } = item;
    if (!validEntry(item, folder)) {
      throw new FilesError("invalid");
    }
    const key = path.join("/");
    if (entries.has(key)) {
      return;
    }
    bytes += item.size ?? 0;
    if (entries.size >= archiveEntryLimit || bytes > archiveByteLimit) {
      throw new FilesError("archive-limit");
    }
    entries.set(key, item);
  }

  const root = roots[0];
  if (roots.length === 1 && root.kind === "folder" && !root.path.length) {
    entries.set("", root);
  } else {
    for (const item of roots) {
      add(item, parent);
    }
  }
  await listFolders(entries, signal, add);

  const name =
    roots.length === 1 && roots[0].kind === "folder"
      ? roots[0].path.at(-1)
      : parent.at(-1);
  return { entries, filename: `${name || "OneDrive"}.zip`, parent };
}

async function* zipEntries(
  { entries, parent }: Awaited<ReturnType<typeof planArchive>>,
  signal: AbortSignal
) {
  let remaining = archiveByteLimit;
  for (const item of entries.values()) {
    signal.throwIfAborted();
    const name = item.path.slice(parent.length).join("/");
    const lastModified =
      item.modifiedAt && Number.isFinite(Date.parse(item.modifiedAt))
        ? new Date(item.modifiedAt)
        : undefined;
    if (item.kind === "folder") {
      if (name) {
        yield { name: `${name}/`, lastModified };
      }
      continue;
    }
    // Each file has its own Worker invocation and a fresh permission check.
    // biome-ignore lint/performance/noAwaitInLoops: Drain one file before opening the next.
    const response = await fetch(filesApiHref("content", item.path), {
      redirect: "error",
      signal,
    });
    if (response.status !== 200 || !response.body) {
      await response.body?.cancel();
      throw new FilesError(
        response.status === 429 ? "rate-limited" : "unavailable"
      );
    }
    // The listing can be stale or omit sizes. Enforce the limit on actual bytes.
    const input = response.body.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, controller) {
          remaining -= chunk.byteLength;
          if (remaining < 0) {
            throw new FilesError("archive-limit");
          }
          controller.enqueue(chunk);
        },
      })
    );
    yield { input, name, lastModified };
  }
}

export async function createArchive(
  roots: readonly ArchiveItem[],
  signal: AbortSignal
) {
  signal.throwIfAborted();
  const plan = await planArchive(roots, signal);
  const blob = await downloadZip(zipEntries(plan, signal)).blob();
  return { blob, filename: plan.filename };
}
