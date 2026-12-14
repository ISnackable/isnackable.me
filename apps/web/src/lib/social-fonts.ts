import { env } from "cloudflare:workers";
import notoJapanese from "@fontsource/noto-sans-jp/unicode.json";
import notoChinese from "@fontsource/noto-sans-sc/unicode.json";
import type { Locale } from "@repo/internationalization/locales";

type FontWeight = 400 | 700;

const han = /\p{Script=Han}/u;
const kana = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const eastAsianPunctuation = /^[\u3000-\u303f\uff01-\uffef]$/u;

async function font(
  packageName: string,
  subset: string,
  name: string,
  weight: FontWeight
) {
  const filename = `${packageName}-${subset}-${weight}-normal.woff`;
  const response = await env.ASSETS.fetch(
    `https://assets.local/social-fonts/${filename}`
  );
  if (!response.ok) {
    throw new Error(`Unable to load social card font ${filename}`);
  }
  return { name, data: await response.arrayBuffer(), weight };
}

const latinFonts = () =>
  Promise.all([
    font("arimo", "latin", "Arimo", 400),
    font("arimo", "latin", "Arimo", 700),
    font("arimo", "latin-ext", "Arimo Extended", 400),
    font("arimo", "latin-ext", "Arimo Extended", 700),
  ]);

function matchingSubsets(ranges: Record<string, string>, points: number[]) {
  return Object.entries(ranges).flatMap(([subset, range]) => {
    if (!subset.startsWith("[")) {
      return [];
    }
    const matches = range.split(",").some((interval) => {
      const [start, end = start] = interval.trim().slice(2).split("-");
      return points.some(
        (point) =>
          point >= Number.parseInt(start, 16) &&
          point <= Number.parseInt(end, 16)
      );
    });
    return matches ? [subset.slice(1, -1)] : [];
  });
}

/** Load only the CJK font assets needed by the text on this card. */
export async function getSocialFonts(text: string, locale: Locale) {
  const characters = [...new Set(text)];
  const points = characters
    .filter(
      (character) =>
        han.test(character) ||
        kana.test(character) ||
        eastAsianPunctuation.test(character)
    )
    .map((character) => character.codePointAt(0) as number);
  const japanese =
    locale === "ja" || characters.some((character) => kana.test(character));
  const packageName = japanese ? "noto-sans-jp" : "noto-sans-sc";
  const subsets = points.length
    ? matchingSubsets(japanese ? notoJapanese : notoChinese, points)
    : [];
  const [latin, cjk] = await Promise.all([
    latinFonts(),
    Promise.all(
      subsets.map((subset) => font(packageName, subset, `Noto ${subset}`, 700))
    ),
  ]);
  return [...latin, ...cjk];
}
