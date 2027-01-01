import regular from "@fontsource/arimo/files/arimo-latin-400-normal.woff2?url";
import bold from "@fontsource/arimo/files/arimo-latin-700-normal.woff2?url";
import japanese from "@fontsource/noto-sans-jp/files/noto-sans-jp-japanese-700-normal.woff2?url";
import chinese from "@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-700-normal.woff2?url";
import { initSync, Renderer } from "@takumi-rs/wasm";
import wasm from "@takumi-rs/wasm/auto";
import { env } from "cloudflare:workers";

import type { Locale } from "@repo/internationalization/locales";

import { socialCard, type SocialCard } from "./social-card";

initSync({ module: wasm });
const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\uff01-\uffef]/u;
const kana = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;

async function loadFont(url: string, name: string, weight: number) {
  const response = await env.ASSETS.fetch(new URL(url, "https://assets.local"));

  if (!response.ok) {
    throw new Error("Social card font unavailable");
  }

  return { name, weight, data: await response.arrayBuffer() };
}

export async function renderCard(card: SocialCard, locale: Locale) {
  const text = Object.values(card).join(" ");
  const fonts = [loadFont(regular, "Arimo", 400), loadFont(bold, "Arimo", 700)];

  if (cjk.test(text)) {
    const url = locale === "ja" || kana.test(text) ? japanese : chinese;

    fonts.push(loadFont(url, "Noto", 700));
  }

  const sources = await Promise.all(fonts);
  const renderer = new Renderer();

  try {
    return await renderer.render(socialCard(card), {
      width: 1200,
      height: 630,
      format: "png",
      fonts: sources,
    });
  } finally {
    renderer.free();
  }
}
