import { filesCardPrefix, previewPrefix, routes } from "@repo/config/routes";
import { filesSecurityHeaders } from "@repo/files/server/security-headers";
import { isLocale } from "@repo/internationalization/locales";
import { nosecone, noseconeOptions } from "@repo/security/headers";
import type { APIContext } from "astro";
import { readerPages } from "./reader-cache";

const readerHeaders = nosecone(noseconeOptions);
const filesPageHeaders = filesSecurityHeaders("page");
const filesApiHeaders = filesSecurityHeaders("api");

/** Match the original path before Astro rewrites it. A file can itself be named opengraph-image. */
export function requestPolicy({ request, url, routePattern }: APIContext) {
  const [, root, section] = url.pathname.split("/");
  const rootPath = `/${root}`;

  if (root === "api" && section === "files") {
    return { kind: "files-api", headers: filesApiHeaders } as const;
  }
  if (rootPath === filesCardPrefix) {
    return { kind: "files-static", headers: filesPageHeaders } as const;
  }

  const localized = isLocale(root);
  const page = localized ? `/${section}` : rootPath;
  if (page === routes.files) {
    return {
      kind: "files",
      headers: filesPageHeaders,
      rememberLocale:
        localized && (request.method === "GET" || request.method === "HEAD"),
    } as const;
  }

  return {
    kind: rootPath === previewPrefix ? "preview" : "reader",
    headers: readerHeaders,
    readerPage: readerPages.has(routePattern),
  } as const;
}

export type RequestPolicy = ReturnType<typeof requestPolicy>;
