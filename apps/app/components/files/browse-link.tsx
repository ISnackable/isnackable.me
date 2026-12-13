import { browseHref } from "@files/lib/files/paths";
import type { Locale } from "@repo/internationalization/locales";
import type { ComponentProps } from "react";
import { Link } from "wouter";

type BrowseLinkProps = Omit<ComponentProps<"a">, "href"> & {
  readonly locale: Locale;
  readonly path: readonly string[];
};

export function BrowseLink({ locale, path, ...props }: BrowseLinkProps) {
  return <Link {...props} href={browseHref(locale, path)} />;
}
