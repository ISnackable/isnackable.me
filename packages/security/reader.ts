import { createContentSecurityPolicy } from "nosecone";

// Stage separately from Files and Studio. Browser tests observe violations
// locally without forwarding visited URLs or policy reports to a third party.
export const [, readerPolicy] = createContentSecurityPolicy({
  directives: {
    defaultSrc: ["'self'"],
    baseUri: ["'none'"],
    objectSrc: ["'none'"],
    formAction: ["'self'"],
    frameAncestors: ["'self'"],
    frameSrc: ["'self'", "https://giscus.app"],
    fontSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    scriptSrc: [
      "'self'",
      "'unsafe-inline'",
      "https://www.googletagmanager.com",
    ],
    scriptSrcAttr: ["'none'"],
    workerSrc: ["'self'", "blob:"],
    imgSrc: [
      "'self'",
      "data:",
      "blob:",
      "https://cdn.sanity.io",
      "https://github.com",
      "https://avatars.githubusercontent.com",
    ],
    // The music schema accepts direct HTTPS tracks from the editor's chosen host.
    mediaSrc: ["'self'", "https:"],
    connectSrc: [
      "'self'",
      "https://cdn.sanity.io",
      "https://*.api.sanity.io",
      "https://www.googletagmanager.com",
      "https://*.google-analytics.com",
      "https://*.analytics.google.com",
      "https://*.sentry.io",
    ],
    reportTo: ["reader-csp"],
  },
});
