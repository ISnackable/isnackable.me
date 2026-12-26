// Sanity's s1 hashes include standard Base64 punctuation. Keep tags opaque
// and small enough for 100 of them to fit in one 16 KiB signed batch.
export const syncTagPattern = /^s1:[A-Za-z0-9+/_-]{1,125}$/;
export const maxBatchTags = 100;
export const maxBatchBytes = 16 * 1024;

export function hasSyncTags(tags: unknown): tags is string[] {
  return (
    Array.isArray(tags) &&
    tags.length > 0 &&
    tags.every((tag) => typeof tag === "string" && syncTagPattern.test(tag))
  );
}
