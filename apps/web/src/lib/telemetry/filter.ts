import type { BrowserOptions, ErrorEvent } from "@sentry/browser";

const errorType =
  /^(?:(?:Aggregate|Eval|Range|Reference|Syntax|Type|URI)?Error|DOMException|UnhandledRejection)$/;
const asset = /\/_astro\/[\w.-]+\.js$/;
const queryOrHash = /[?#]/;

// Error messages, URLs, breadcrumbs and local variables can all contain credentials.
// Keep only the error class and locations within our built scripts.
export function browserError(event: ErrorEvent): ErrorEvent | null {
  const values = event.exception?.values;

  if (!values?.length) {
    return null;
  }

  return {
    type: undefined,
    event_id: event.event_id,
    timestamp: event.timestamp,
    platform: event.platform,
    level: event.level,
    exception: {
      values: values.map(({ type, stacktrace }) => ({
        type: type && errorType.test(type) ? type : "Error",
        stacktrace: {
          frames: stacktrace?.frames?.map(({ filename, lineno, colno }) => ({
            filename: filename?.split(queryOrHash, 1)[0].match(asset)?.[0],
            lineno,
            colno,
          })),
        },
      })),
    },
  };
}

export const sentryDefaults: BrowserOptions = {
  defaultIntegrations: false,
  beforeSend: browserError,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    stackFrameVariables: false,
    frameContextLines: 0,
  },
};
