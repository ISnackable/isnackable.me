import type { ComponentProps } from "react";
import { Link } from "wouter";

import type { Locale } from "@repo/internationalization/locales";

import { browseHref } from "../contracts/paths";

type BrowseLinkProps = Omit<ComponentProps<"a">, "href"> & {
  readonly locale: Locale;
  readonly path: readonly string[];
};

export function BrowseLink({ locale, path, ...props }: BrowseLinkProps) {
  return <Link {...props} href={browseHref(locale, path)} />;
}
