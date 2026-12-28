import { DesignSystemProvider } from "@repo/design-system/provider";
import type { FilesDictionary } from "@repo/internationalization/dictionaries";
import type { Locale } from "@repo/internationalization/locales";
import { SWRConfig } from "swr";
import { type AroundNavHandler, Router } from "wouter";
import { usePathname } from "wouter/use-browser-location";
import { browseHref, filesPathname } from "../contracts/paths";
import { BrowseView } from "./browse-view";
import { FilesStatus } from "./status";

interface Props {
  readonly dictionary: FilesDictionary;
  readonly locale: Locale;
  readonly pathname: string;
}

// Reset only on link navigation so history traversal can restore its own scroll.
const navigateFiles: AroundNavHandler = (navigate, to, options) => {
  navigate(to, options);
  window.scrollTo(0, 0);
};

export default function FilesBrowser({ dictionary, locale, pathname }: Props) {
  const location = usePathname({ ssrPath: pathname });
  const path = filesPathname(location);
  const { files } = dictionary;

  return (
    <Router aroundNav={navigateFiles} ssrPath={pathname}>
      <DesignSystemProvider>
        <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-7 pb-16 sm:px-6 sm:pt-10">
          <SWRConfig value={{ shouldRetryOnError: false }}>
            {path ? (
              <BrowseView
                key={location}
                locale={locale}
                messages={files}
                path={path}
              />
            ) : (
              <FilesStatus
                description={files.missingDescription}
                home={{ href: browseHref(locale), label: files.home }}
                title={files.missing}
              />
            )}
          </SWRConfig>
        </main>
      </DesignSystemProvider>
    </Router>
  );
}
