import { getSentryDsn } from "./config";
import { sentryDefaults } from "./filter";

let initialization: Promise<void> | undefined;

export function initializeSentry(value?: string) {
  const dsn = getSentryDsn(value);

  if (!dsn) {
    return;
  }

  initialization ??= import("@sentry/browser")
    .then((sdk) => {
      sdk.init({
        ...sentryDefaults,
        dsn,
        integrations: [sdk.globalHandlersIntegration()],
      });
    })
    .catch(() => {
      initialization = undefined;
    });

  return initialization;
}
