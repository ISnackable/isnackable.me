import { sentryDefaults } from "./options";

let initialization: Promise<void> | undefined;

export function initializeSentry(dsn?: string) {
  if (!dsn) {
    return;
  }
  initialization ??= import("@sentry/browser")
    .then((sdk) => {
      sdk.init({
        ...sentryDefaults,
        dsn,
        replaysOnErrorSampleRate: 1,
        replaysSessionSampleRate: 0.1,
        integrations: [
          sdk.browserTracingIntegration(),
          sdk.replayIntegration({ maskAllText: true, blockAllMedia: true }),
          sdk.consoleLoggingIntegration({ levels: ["log", "error", "warn"] }),
        ],
      });
    })
    .catch(() => {
      initialization = undefined;
    });
  return initialization;
}
