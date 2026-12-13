import type { HeroSectionContent } from "@repo/cms/content/pages";
import { contentText } from "@repo/cms/content/text";
import type { PortfolioDictionary } from "@repo/internationalization";
import { stegaClean } from "@sanity/client/stega";
import { ArrowUpRightIcon, FileCode2Icon, FileTextIcon } from "lucide-react";
import { Folder } from "./folder";

export function HeroFolder({
  items,
  label,
  copy,
  locale,
}: {
  items: NonNullable<HeroSectionContent["folderItems"]>;
  label: string;
  copy: PortfolioDictionary["web"]["home"]["folder"];
  locale: string;
}) {
  return (
    <Folder label={label}>
      {items.map(({ _key, document }) => {
        if (!document) {
          return null;
        }
        const isProject = document._type === "project";
        const Icon = isProject ? FileCode2Icon : FileTextIcon;
        return (
          <a
            className="hero-folder-card"
            href={`/${locale}/${isProject ? "projects" : "blog"}/${encodeURIComponent(stegaClean(document.slug ?? ""))}`}
            key={_key}
          >
            <span className="hero-folder-card-meta">
              <Icon aria-hidden="true" />
              <span>{isProject ? copy.project : copy.article}</span>
              <ArrowUpRightIcon aria-hidden="true" />
            </span>
            <span className="hero-folder-card-title">{document.title}</span>
            {contentText(document.summary) ? (
              <span className="hero-folder-card-summary">
                {document.summary}
              </span>
            ) : null}
          </a>
        );
      })}
    </Folder>
  );
}
