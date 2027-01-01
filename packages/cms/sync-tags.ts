import { z } from "zod";

// Sanity's s1 hashes include standard Base64 punctuation. Keep tags opaque
// and small enough for 100 of them to fit in one 16 KiB signed batch.
const syncTagPattern = /^s1:[A-Za-z0-9+/_-]{1,125}$/;

export const maxBatchTags = 100;

export const maxBatchBytes = 16 * 1024;

export const syncTagList = z.array(z.string().regex(syncTagPattern)).nonempty();
