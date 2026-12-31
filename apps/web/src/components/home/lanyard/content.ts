import type { LanyardDictionary } from "./configuration";
import {
  details,
  FONT,
  front,
  frontColors,
  HEIGHT,
  portrait,
  socialMarks,
  summaryText,
  WIDTH,
} from "./face";

type BadgeContext = OffscreenCanvasRenderingContext2D;
const WHITESPACE = /\s+/u;

function textLines(ctx: BadgeContext, text: string, maxWidth: number) {
  const lines: string[] = [];

  for (const paragraph of text.split("\n")) {
    let line = "";

    for (const word of paragraph.split(WHITESPACE)) {
      const next = line ? `${line} ${word}` : word;

      if (ctx.measureText(next).width <= maxWidth) {
        line = next;
        continue;
      }

      if (line) {
        lines.push(line);
      }

      line = "";

      for (const character of Array.from(word)) {
        if (line && ctx.measureText(line + character).width > maxWidth) {
          lines.push(line);
          line = "";
        }

        line += character;
      }
    }

    lines.push(line);
  }

  return lines;
}

interface TextOptions {
  color: string;
  fitWidth?: boolean;
  letterSpacing?: number;
  lineHeight?: number;
  maxLines?: number;
  maxWidth?: number;
  size: number;
  weight?: number;
  x?: number;
  y: number;
}

function drawText(
  ctx: BadgeContext,
  text: string,
  {
    color,
    fitWidth = false,
    letterSpacing = 0,
    size,
    x = 83,
    y,
    weight = 400,
    maxWidth = 550,
    maxLines = 1,
    lineHeight = size * 1.2,
  }: TextOptions,
) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.letterSpacing = `${letterSpacing}px`;

  if (fitWidth) {
    const width = ctx.measureText(text).width;

    if (width > maxWidth) {
      ctx.font = `${weight} ${(size * (maxWidth - 1)) / width}px ${FONT}`;
    }
  }

  ctx.fillStyle = color;
  // Center the font box inside the same line height as the HTML preview.
  ctx.textBaseline = "alphabetic";
  const metrics = ctx.measureText("Mg");
  const box = maxLines === 1 ? size : lineHeight;
  const baseline = y + (box + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
  const lines = textLines(ctx, text, maxWidth);

  for (const [index, value] of lines.slice(0, maxLines).entries()) {
    let line = value;

    if (index === maxLines - 1 && lines.length > maxLines) {
      while (line && ctx.measureText(`${line}…`).width > maxWidth) {
        line = Array.from(line).slice(0, -1).join("");
      }

      line += "…";
    }

    ctx.fillText(line, x, baseline + index * lineHeight);
  }

  return y + Math.min(lines.length, maxLines) * lineHeight;
}

function pill(
  ctx: BadgeContext,
  label: string,
  isDark: boolean,
  { x, y, width, radius = 23 }: { x: number; y: number; width: number; radius?: number },
) {
  if (!label) {
    return;
  }

  const colors = isDark ? frontColors.dark : frontColors.light;

  ctx.beginPath();
  ctx.roundRect(x, y, width, 46, radius);
  ctx.fillStyle = colors.pill;
  ctx.fill();
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = `400 22px ${FONT}`;
  const textWidth = Math.min(width - 24, ctx.measureText(label).width);

  drawText(ctx, label, {
    color: colors.label,
    size: 22,
    x: x + (width - textWidth) / 2,
    y: y + 12,
    maxWidth: width - 24,
  });
}

function socialMark(ctx: BadgeContext, path: string, x: number, isDark: boolean) {
  pill(ctx, " ", isDark, { x, y: 870, width: 46, radius: 12 });
  ctx.save();
  ctx.translate(x + 8, 878);
  ctx.scale(1.25, 1.25);
  ctx.fillStyle = isDark ? frontColors.dark.label : frontColors.light.label;
  // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- Canvas fill draws the path once.
  ctx.fill(new Path2D(path));
  ctx.restore();
}

function paintFront(
  ctx: BadgeContext,
  profile: LanyardDictionary["badgeProfile"],
  isDark: boolean,
  avatar: ImageBitmap | null,
) {
  const colors = isDark ? frontColors.dark : frontColors.light;

  if (avatar) {
    const { x, y, radius, border, cropX, cropY, cropSize } = portrait;

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      avatar,
      avatar.width * cropX,
      avatar.height * cropY,
      avatar.width * cropSize,
      avatar.height * cropSize,
      x - radius,
      y - radius,
      radius * 2,
      radius * 2,
    );
    ctx.restore();
    ctx.beginPath();
    ctx.arc(x, y, radius + border / 2, 0, Math.PI * 2);
    ctx.strokeStyle = portrait.color;
    ctx.lineWidth = border;
    ctx.stroke();
  }

  if (profile.status) {
    ctx.beginPath();
    ctx.arc(428, 243, 11, 0, Math.PI * 2);
    ctx.fillStyle = colors.status;
    ctx.fill();
    drawText(ctx, profile.status, { ...front.status, color: colors.status });
  }

  drawText(ctx, profile.pass, { ...front.pass, color: colors.pass });
  const nameBottom = drawText(ctx, profile.name, {
    ...front.name,
    color: colors.name,
  });

  drawText(ctx, summaryText(profile), {
    ...front.summary,
    color: colors.summary,
    y: Math.max(front.summary.y, nameBottom + front.summaryGap),
  });

  for (const [index, position] of details.entries()) {
    pill(ctx, profile.details[index] ?? "", isDark, position);
  }

  for (const { path, x } of socialMarks) {
    socialMark(ctx, path, x, isDark);
  }
}

function paintBack(
  ctx: BadgeContext,
  profile: LanyardDictionary["cardBackProfile"],
  isDark: boolean,
) {
  drawText(ctx, profile.title, {
    color: isDark ? "#f4f0ea" : "#111111",
    fitWidth: true,
    size: 80,
    weight: 700,
    y: 163,
  });
  ctx.fillStyle = isDark ? "#333333" : "#e5e5e5";
  ctx.fillRect(83, 301, 550, 4);
  drawText(ctx, profile.subtitle, {
    color: isDark ? "#eaeaea" : "#222222",
    size: 59,
    weight: 650,
    y: 383,
    maxLines: 3,
    lineHeight: 63,
  });
  drawText(ctx, profile.description, {
    color: isDark ? "#b0b0b0" : "#555555",
    size: 33,
    y: 603,
    maxLines: 6,
    lineHeight: 39,
  });
  drawText(ctx, profile.footer, {
    color: isDark ? "#888888" : "#777777",
    letterSpacing: 0.44,
    size: 22,
    weight: 700,
    y: 897,
  });
}

// Authored strings are drawn at runtime, so Sanity edits and theme changes
// update both faces without replacing the card with a static image asset.
export function paintBadgeFace(
  canvas: OffscreenCanvas,
  side: "front" | "back",
  dictionary: LanyardDictionary,
  isDark: boolean,
  avatar: ImageBitmap | null,
) {
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    return;
  }

  ctx.save();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.scale(canvas.width / WIDTH, canvas.height / HEIGHT);

  if (side === "front") {
    paintFront(ctx, dictionary.badgeProfile, isDark, avatar);
  } else {
    paintBack(ctx, dictionary.cardBackProfile, isDark);
  }

  ctx.restore();
}
