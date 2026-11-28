"use client";

import { NotFound } from "@repo/design-system/components/ui/not-found";
import {
  defaultLocale,
  isLocale,
  type Locale,
} from "@repo/internationalization/locales";
import { useEffect, useSyncExternalStore } from "react";

type Messages = Record<
  Locale,
  { home: string; notFoundDescription: string; notFoundTitle: string }
>;

function subscribe() {
  // The standalone document only changes URLs on a full navigation.
  return () => undefined;
}

function getBrowserLocale() {
  const [, prefix] = window.location.pathname.split("/");
  return isLocale(prefix) ? prefix : defaultLocale;
}

export function GlobalNotFoundContent({ messages }: { messages: Messages }) {
  // Vercel can serve one prerendered 404 for every unmatched URL.
  const locale = useSyncExternalStore(
    subscribe,
    getBrowserLocale,
    () => defaultLocale
  );
  const { home, notFoundDescription, notFoundTitle } = messages[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = notFoundTitle;
  }, [locale, notFoundTitle]);

  return (
    <NotFound
      actionLabel={home}
      className="min-h-svh"
      description={notFoundDescription}
      homeHref={`/${locale}`}
      title={notFoundTitle}
    />
  );
}
