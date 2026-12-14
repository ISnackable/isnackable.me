/**
 * Generic Typst project + compiled artifact shapes.
 *
 * `@repo/typst` is resume-agnostic: a `TypstProject` is just a set of text
 * files, remote asset URLs, an entrypoint, and a download filename. The
 * resume-specific generator lives in `apps/web`.
 */
export interface TypstProject {
  /** Remote asset URLs (images, `.bib`) fetched at compile time, keyed by path. */
  assets: Record<string, string>;
  /** Suggested download filename for PDF output. */
  filename: string;
  /** Generated `.typ` / `.toml` source files keyed by path. */
  files: Record<string, string>;
  /** Locale used to choose language-specific CJK glyphs. */
  locale: string;
  /** Entrypoint path (e.g. `cv.typ`). */
  mainFile: string;
}
