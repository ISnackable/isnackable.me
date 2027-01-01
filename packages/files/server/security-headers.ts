import { nosecone, noseconeOptions } from "@repo/security/headers";

import { markdownImageOrigins } from "../contracts/preview";

const development = process.env.NODE_ENV === "development";

export function filesSecurityHeaders(target: "api" | "page"): Headers {
  const headers = nosecone({
    ...noseconeOptions,
    referrerPolicy: { policy: ["no-referrer"] },
    contentSecurityPolicy: {
      directives:
        target === "api"
          ? { defaultSrc: ["'none'"], sandbox: [] }
          : {
              baseUri: ["'none'"],
              connectSrc: ["'self'"],
              defaultSrc: ["'self'"],
              fontSrc: ["'self'", "data:"],
              formAction: ["'self'"],
              frameAncestors: ["'none'"],
              frameSrc: ["'none'"],
              imgSrc: ["'self'", "data:", "blob:", ...markdownImageOrigins],
              mediaSrc: ["'self'", "blob:"],
              objectSrc: ["'none'"],
              scriptSrc: [
                "'self'",
                "'unsafe-inline'",
                "'wasm-unsafe-eval'",
                ...(development ? (["'unsafe-eval'"] as const) : []),
              ],
              styleSrc: ["'self'", "'unsafe-inline'"],
              workerSrc: ["'self'", "blob:"],
            },
    },
  });

  headers.set("X-Robots-Tag", "noindex, nofollow");

  return headers;
}
