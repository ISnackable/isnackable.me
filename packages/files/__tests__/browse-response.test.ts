// @vitest-environment node

import { expect, test } from "vitest";

import { fetchBrowsePage } from "../ui/client";

function jsonUrl(value: unknown) {
  return `data:application/json,${encodeURIComponent(JSON.stringify(value))}`;
}

test("the browser accepts file properties and strips private fields", async () => {
  const entry = {
    kind: "file",
    name: "test.txt",
    path: ["test.txt"],
    size: 7,
    mimeType: "text/plain",
  };
  const url = jsonUrl({
    kind: "file",
    entry: { ...entry, downloadUrl: "private" },
    driveId: "private",
  });

  await expect(fetchBrowsePage(url)).resolves.toEqual({ kind: "file", entry });
});

test.each([
  "data:text/html,upstream%20error",
  jsonUrl({
    kind: "file",
    entry: { kind: "folder", name: "folder", path: [] },
  }),
  jsonUrl({
    kind: "folder",
    entry: { kind: "folder", name: "root", path: [] },
    entries: [{ kind: "file", name: "missing path" }],
    nextCursor: null,
  }),
])("invalid listing %s becomes an unavailable error", async (url) => {
  await expect(fetchBrowsePage(url)).rejects.toMatchObject({
    code: "unavailable",
  });
});
