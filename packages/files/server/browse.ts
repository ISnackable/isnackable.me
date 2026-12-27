import { createHash } from "node:crypto";
import { FilesError } from "../contracts/errors";
import type { BrowsePage } from "../contracts/responses";
import { readCachedFirstPage, type WaitUntil } from "./browse-cache";
import { readCursor, sealCursor } from "./cursor";
import { openPublishedDrive, type PublishedDrive } from "./drive/connection";
import {
  isPublishedFile,
  listFolderEntries,
  oneDrivePathKey,
  resolveEntry,
} from "./drive/entries";
import { jsonError, noStore, pathFromQuery } from "./http";

async function readBrowsePage(
  drive: PublishedDrive,
  path: readonly string[],
  cursor: string | null,
  signal?: AbortSignal
): Promise<BrowsePage> {
  // The configured root ID lets us fetch its children while verifying the root.
  const [item, rootPage] = await Promise.all([
    resolveEntry(drive, path, { signal }),
    path.length === 0 && cursor === null
      ? listFolderEntries(drive, { id: drive.rootId, path }, undefined, signal)
      : undefined,
  ]);
  if (isPublishedFile(item)) {
    if (cursor !== null) {
      throw new FilesError("invalid-cursor");
    }
    return { entry: { ...item.entry, ...item.properties }, kind: "file" };
  }

  const nextLink =
    cursor === null
      ? undefined
      : readCursor(drive.connectionId, item.id, cursor);
  const page =
    rootPage ??
    (await listFolderEntries(
      drive,
      { id: item.id, path: item.entry.path },
      nextLink,
      signal
    ));
  return {
    entries: page.entries.map(({ entry }) => entry),
    entry: item.entry,
    kind: "folder",
    nextCursor: page.nextLink
      ? sealCursor(drive.connectionId, item.id, page.nextLink)
      : null,
  };
}

async function browseFiles(
  path: readonly string[],
  cursor: string | null,
  signal: AbortSignal,
  waitUntil: WaitUntil
) {
  signal.throwIfAborted();
  const drive = await openPublishedDrive();
  signal.throwIfAborted();
  if (cursor !== null) {
    return await readBrowsePage(drive, path, cursor, signal);
  }

  const hash = createHash("sha256").update(oneDrivePathKey(path)).digest("hex");
  const key = `files:browse:v2:${drive.connectionId}:${hash}`;
  return readCachedFirstPage({
    key,
    signal,
    waitUntil,
    // Background refreshes outlive the incoming request and use their own timeout.
    load: (pageSignal) => readBrowsePage(drive, path, null, pageSignal),
  });
}

export async function serveBrowseRequest(
  request: Request,
  waitUntil: WaitUntil
) {
  const query = new URL(request.url).searchParams;
  try {
    const path = pathFromQuery(query);
    if (query.getAll("cursor").length > 1) {
      throw new FilesError("invalid-cursor");
    }
    const page = await browseFiles(
      path,
      query.get("cursor"),
      request.signal,
      waitUntil
    );
    return Response.json(page, { headers: noStore });
  } catch (error) {
    return jsonError(error);
  }
}
