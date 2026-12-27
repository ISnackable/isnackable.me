import { filesSecurityHeaders } from "@repo/files/server/security-headers";
import { isLocale } from "@repo/internationalization/locales";
import {
  filesApiBots,
  linkPreviewBots,
  publicContentBots,
} from "@repo/security/bots";
import { nosecone, noseconeOptions } from "@repo/security/headers";
import type { APIContext } from "astro";
import { readerPages } from "./reader-cache";

const readerHeaders = nosecone(noseconeOptions);
const filesPageHeaders = filesSecurityHeaders("page");
const filesApiHeaders = filesSecurityHeaders("api");

/** Match the original path before Astro rewrites it. A file can itself be named opengraph-image. */
export function requestPolicy({ request, url, routePattern }: APIContext) {
  const [, root, section] = url.pathname.split("/");
  const isRead = request.method === "GET" || request.method === "HEAD";
  const isShareImage = isRead && routePattern.endsWith("/opengraph-image");

  if (root === "api" && section === "files") {
    return {
      kind: "files-api",
      headers: filesApiHeaders,
      bots: filesApiBots,
    } as const;
  }
  if (root === "files-static") {
    return {
      kind: "files-static",
      headers: filesPageHeaders,
      bots: isShareImage ? null : linkPreviewBots,
    } as const;
  }

  const localized = isLocale(root);
  const page = localized ? section : root;
  if (page === "files") {
    return {
      kind: "files",
      headers: filesPageHeaders,
      bots: linkPreviewBots,
      rememberLocale: localized && isRead,
    } as const;
  }

  return {
    kind: root === "preview" ? "preview" : "reader",
    headers: readerHeaders,
    bots: localized && isShareImage ? null : publicContentBots,
    readerPage: readerPages.has(routePattern),
  } as const;
}

export type RequestPolicy = ReturnType<typeof requestPolicy>;
