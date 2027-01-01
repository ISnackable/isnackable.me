import { LinkIcon } from "lucide-react";

import { Button } from "@repo/design-system/components/ui/button";

import { copyFileLinks, type CopyLinkMessages } from "./copy-links";

export function ShareButton({
  compact = false,
  href,
  label,
  messages,
}: {
  readonly compact?: boolean;
  readonly href: string;
  readonly label: string;
  readonly messages: CopyLinkMessages;
}) {
  return (
    <Button
      aria-label={compact ? label : undefined}
      onClick={() => {
        void copyFileLinks(href, messages);
      }}
      size={compact ? "icon-sm" : "sm"}
      title={compact ? label : undefined}
      type="button"
      variant={compact ? "ghost" : "outline"}
    >
      <LinkIcon aria-hidden data-icon={compact ? undefined : "inline-start"} />
      {!compact && label}
    </Button>
  );
}
