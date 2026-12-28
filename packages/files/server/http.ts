import { FilesError, filesErrorCode } from "../contracts/errors";
import { readFilePath } from "../contracts/paths";

export const noStore = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

const status = {
  "archive-limit": 413,
  invalid: 400,
  "invalid-cursor": 400,
  missing: 404,
  "rate-limited": 429,
  unconfigured: 503,
  unavailable: 503,
};

export function jsonError(error: unknown) {
  const code = filesErrorCode(error);
  return Response.json(
    { error: code },
    { headers: noStore, status: status[code] }
  );
}

export function pathFromQuery(query: URLSearchParams) {
  const path = readFilePath(query.get("path"));
  if (!path || query.getAll("path").length !== 1) {
    throw new FilesError("invalid");
  }
  return path;
}

export function attachment(name: string) {
  const fallback = name.replaceAll(/[^A-Za-z0-9._ -]/g, "_");
  const encoded = encodeURIComponent(name).replaceAll(
    /[!'()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}
