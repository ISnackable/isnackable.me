import { getSentryDsn } from "./analytics";
import { sentryDefaults } from "./options";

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
