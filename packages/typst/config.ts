export const CORE_FONTS = [
  "https://cdn.jsdelivr.net/gh/typst/typst-dev-assets@v0.13.1/files/fonts/IBMPlexSans-Regular.ttf",
  "https://cdn.jsdelivr.net/gh/typst/typst-dev-assets@v0.13.1/files/fonts/IBMPlexSans-Bold.ttf",
  "https://cdn.jsdelivr.net/gh/typst/typst-assets@v0.13.1/files/fonts/NewCMMath-Regular.otf",
  "https://cdn.jsdelivr.net/gh/typst/typst-assets@v0.13.1/files/fonts/NewCMMath-Book.otf",
  "https://cdn.jsdelivr.net/gh/FortAwesome/Font-Awesome@7.2.0/otfs/Font%20Awesome%207%20Brands-Regular-400.otf",
  "https://cdn.jsdelivr.net/gh/FortAwesome/Font-Awesome@7.2.0/otfs/Font%20Awesome%207%20Free-Regular-400.otf",
  "https://cdn.jsdelivr.net/gh/FortAwesome/Font-Awesome@7.2.0/otfs/Font%20Awesome%207%20Free-Solid-900.otf",
];

export const CJK_FONTS = [
  "https://cdn.jsdelivr.net/gh/notofonts/noto-cjk@main/Sans/OTF/SimplifiedChinese/NotoSansCJKsc-Regular.otf",
  "https://cdn.jsdelivr.net/gh/notofonts/noto-cjk@main/Sans/OTF/SimplifiedChinese/NotoSansCJKsc-Bold.otf",
];

export const JAPANESE_FONTS = [
  "https://cdn.jsdelivr.net/gh/notofonts/noto-cjk@main/Sans/OTF/Japanese/NotoSansCJKjp-Regular.otf",
  "https://cdn.jsdelivr.net/gh/notofonts/noto-cjk@main/Sans/OTF/Japanese/NotoSansCJKjp-Bold.otf",
];

const CJK_REGEX =
  /[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF]|[\u3040-\u309F\u30A0-\u30FF]|[\uAC00-\uD7AF]/;

export function needsCJKFont(text: string): boolean {
  return CJK_REGEX.test(text);
}

export const BRILLIANT_CV_IMPORT = "@preview/brilliant-cv:4.1.1";
