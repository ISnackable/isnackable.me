import "./(main)/[locale]/styles.css";
import { fonts } from "@repo/design-system/lib/fonts";
import { ThemeProvider } from "@repo/design-system/providers/theme";
import { defaultLocale } from "@repo/internationalization/locales";
import en from "@repo/internationalization/messages/en.json";
import ja from "@repo/internationalization/messages/ja.json";
import zh from "@repo/internationalization/messages/zh.json";
import type { Metadata } from "next";
import { GlobalNotFoundContent } from "./global-not-found-content";

const messages = { en: en.web.errors, ja: ja.web.errors, zh: zh.web.errors };

export const metadata: Metadata = {
  title: messages[defaultLocale].notFoundTitle,
};

export default function GlobalNotFound() {
  return (
    <html className={fonts} lang={defaultLocale} suppressHydrationWarning>
      <body className="portfolio-theme">
        <ThemeProvider>
          <GlobalNotFoundContent messages={messages} />
        </ThemeProvider>
      </body>
    </html>
  );
}
