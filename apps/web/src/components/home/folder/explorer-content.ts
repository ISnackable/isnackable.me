import Code2Icon from "@lucide/astro/icons/code-xml";
import ScanLineIcon from "@lucide/astro/icons/scan-line";
import ServerCogIcon from "@lucide/astro/icons/server-cog";

import type { InterestStyle } from "@repo/cms/content/about";

export type ArtifactKind = "workspace" | "phone" | "flow" | "timeline";

/** Reusable visual presets; each topic's identity and copy come from the CMS. */
export const interestPresentation: Record<
  InterestStyle,
  { icon: typeof Code2Icon; tone: string; artwork: ArtifactKind }
> = {
  software: { icon: Code2Icon, tone: "brand", artwork: "workspace" },
  systems: { icon: ServerCogIcon, tone: "amber", artwork: "phone" },
  security: { icon: ScanLineIcon, tone: "teal", artwork: "flow" },
};
