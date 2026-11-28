const resumePath = "/resume";

export const routes = {
  blog: "/blog",
  projects: "/projects",
  resume: resumePath,
  resumePdf: `${resumePath}/pdf`,
} as const;

export function localizedPath(locale: string, path: string) {
  return `/${locale}${path}`;
}
