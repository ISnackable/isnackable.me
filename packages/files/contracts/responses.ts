import { z } from "zod/mini";

const metadata = {
  modifiedAt: z.optional(z.string()),
  name: z.string(),
  path: z.readonly(z.array(z.string())),
};
const file = z.object({
  ...metadata,
  kind: z.literal("file"),
  size: z.optional(z.number()),
});
const folder = z.object({
  ...metadata,
  kind: z.literal("folder"),
  size: z.optional(z.never()),
});
const entry = z.discriminatedUnion("kind", [file, folder]);

const properties = z.object({
  hashes: z.nullish(
    z.object({
      quickXorHash: z.nullish(z.string()),
      sha1Hash: z.nullish(z.string()),
    }),
  ),
  mimeType: z.nullish(z.string()),
});
const details = z.object({ ...file.shape, ...properties.shape });

// Both pagination and recursive downloads consume the same public response.
export const browsePageSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("file"), entry: details }),
  z.object({
    kind: z.literal("folder"),
    entry: folder,
    entries: z.readonly(z.array(entry)),
    nextCursor: z.nullable(z.string()),
  }),
]);

export const errorResponseSchema = z.object({
  error: z.enum([
    "archive-limit",
    "invalid",
    "invalid-cursor",
    "missing",
    "rate-limited",
    "unavailable",
    "unconfigured",
  ]),
});

export type FileMetadata = Readonly<z.infer<typeof file>>;

export type FolderMetadata = Readonly<z.infer<typeof folder>>;

export type FileEntry = FileMetadata | FolderMetadata;

export type FileProperties = Readonly<z.infer<typeof properties>>;

export type FileDetails = Readonly<z.infer<typeof details>>;

export type BrowsePage = Readonly<z.infer<typeof browsePageSchema>>;

export type FilesErrorCode = z.infer<typeof errorResponseSchema>["error"];
