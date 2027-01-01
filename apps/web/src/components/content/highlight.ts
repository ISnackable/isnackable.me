import { codeToHtml, isSupportedLanguage } from "@pierre/highlights";
import type { Lang, Theme } from "@pierre/highlights";

// Content labels without a built-in Highlights alias use their base grammar.
const aliases = new Map<string, Lang>([
  ["arduino", "cpp"],
  ["atom", "xml"],
  ["basic", "vb"],
  ["clike", "c"],
  ["dotnet", "csharp"],
  ["ino", "cpp"],
  ["markup", "html"],
  ["mathml", "xml"],
  ["mysql", "sql"],
  ["rss", "xml"],
  ["ssml", "xml"],
  ["webmanifest", "json"],
]);

const theme = {
  name: "Reader",
  appearance: "light",
  cssVariables: { prefix: "--code-" },
  style: {
    syntax: {
      comment: "comment",
      keyword: "keyword",
      operator: "keyword",
      tag: "keyword",
      string: "string",
      function: "function",
      constructor: "function",
      type: "function",
      number: "literal",
      boolean: "literal",
      property: "literal",
    },
  },
} satisfies Theme;

const decoder = new TextDecoder();

export function highlight(code: string, language: string) {
  const lang = isSupportedLanguage(language)
    ? language
    : (aliases.get(language.toLowerCase()) ?? "plain");

  return decoder.decode(codeToHtml(code, { lang, theme }));
}
