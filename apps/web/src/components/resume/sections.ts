import { stegaClean } from "@sanity/client/stega";

const defaultSections = [
  "education",
  "professional",
  "projects",
  "certificates",
  "publications",
  "skills",
] as const;

export type SectionKey = (typeof defaultSections)[number];

export function resumeSections(order?: string[] | null): readonly SectionKey[] {
  const selected = stegaClean(order ?? []).filter((key): key is SectionKey =>
    defaultSections.some((section) => section === key)
  );
  return selected.length ? [...new Set(selected)] : defaultSections;
}
