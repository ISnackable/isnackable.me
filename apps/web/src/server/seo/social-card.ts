import type { Node } from "@takumi-rs/wasm";

export interface SocialCard {
  brand: string;
  description: string;
  host: string;
  label: string;
  title: string;
}

const ink = "#242129";
const purple = "#5a36ac";
const border = "1px solid #dcd2e9";

// Keep all editorial content in text nodes. No HTML parsing or remote images.
export function socialCard({
  brand,
  description,
  host,
  label,
  title,
}: SocialCard): Node {
  const longTitle = Array.from(title).length > 48;
  return {
    type: "container",
    style: {
      width: "100%",
      height: "100%",
      backgroundColor: "#faf8f3",
      backgroundImage:
        "radial-gradient(circle at 1px 1px, #e7dfec 1px, transparent 0)",
      backgroundSize: "24px 24px",
      color: ink,
      fontFamily: "Arimo, Noto, sans-serif",
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      padding: "75px 87px",
      position: "relative",
      overflow: "hidden",
    },
    children: [
      {
        type: "container",
        style: {
          position: "absolute",
          inset: "0 46px",
          borderLeft: border,
          borderRight: border,
        },
      },
      {
        type: "container",
        style: {
          position: "absolute",
          inset: "46px 0",
          borderTop: border,
          borderBottom: border,
        },
      },
      {
        type: "container",
        style: {
          display: "flex",
          alignItems: "center",
          gap: 14,
          fontSize: 26,
          fontWeight: 700,
        },
        children: [
          {
            type: "container",
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: purple,
              color: "white",
              fontSize: 21,
              width: 40,
              height: 40,
              borderRadius: 8,
            },
            children: [{ type: "text", text: "//" }],
          },
          { type: "text", text: brand },
        ],
      },
      {
        type: "container",
        style: { display: "flex", flexDirection: "column", gap: 18 },
        children: [
          {
            type: "text",
            text: label,
            style: { color: purple, fontWeight: 700, fontSize: 24 },
          },
          {
            type: "text",
            text: title,
            style: {
              fontWeight: 700,
              fontSize: longTitle ? 60 : 76,
              lineHeight: 1.1,
              lineClamp: longTitle ? 3 : 2,
              overflow: "hidden",
              overflowWrap: "anywhere",
            },
          },
          {
            type: "text",
            text: description,
            style: {
              color: "#5b5564",
              fontSize: 30,
              lineHeight: 1.3,
              lineClamp: 2,
              overflow: "hidden",
              overflowWrap: "anywhere",
            },
          },
        ],
      },
      {
        type: "container",
        style: {
          display: "flex",
          alignItems: "center",
          gap: 14,
          color: "#5b5564",
          fontSize: 22,
        },
        children: [
          {
            type: "container",
            style: { width: 44, height: 3, backgroundColor: "#8059cc" },
          },
          { type: "text", text: host },
        ],
      },
    ],
  };
}
