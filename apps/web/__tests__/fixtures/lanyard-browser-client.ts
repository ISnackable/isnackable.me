import "../../src/components/home/lanyard/controller";
import styles from "../../src/components/home/lanyard/lanyard.module.css";
import type { LanyardPreview } from "../../src/components/home/lanyard/preview";
import { fixtureDictionary, fixturePortrait } from "./lanyard-data";

declare global {
  // biome-ignore lint/style/useVarsOnTop: Global declarations describe test-injected values.
  var __lanyardPreview: LanyardPreview | undefined;
  // biome-ignore lint/style/useVarsOnTop: Global declarations describe test-injected values.
  var __lanyardInitialPortrait: string | undefined;
}

const root = document.querySelector("#lanyard-fixture");
if (!root) {
  throw new Error("Lanyard fixture root missing");
}
const host = document.createElement("div");
host.className = "lanyard-host";
const nav = document.createElement("nav");
root.append(nav, host);
const badge = document.createElement("lanyard-badge");
badge.className = `lanyard-wrapper ${styles.wrapper}`;
let updated = false;
let portrait = false;
let stalled = false;

function configure() {
  badge.dataset.config = JSON.stringify({
    avatarUrl: stalled
      ? "https://lanyard.test/stalled.png"
      : portrait
        ? fixturePortrait
        : globalThis.__lanyardInitialPortrait,
    dictionary: {
      badgeProfile: {
        ...fixtureDictionary.badgeProfile,
        name: updated ? "Updated identity" : "Alex",
      },
      cardBackProfile: {
        ...fixtureDictionary.cardBackProfile,
        title: updated ? "Updated back" : "Access Profile",
      },
    },
    fov: 11,
  });
}

function control(title: string, click: () => void) {
  const button = document.createElement("button");
  button.textContent = title;
  button.onclick = click;
  nav.append(button);
}
control("Update badge", () => {
  updated = true;
  configure();
});
control("Dark theme", () =>
  document.documentElement.classList.replace("light", "dark")
);
control("Toggle badge", () =>
  badge.isConnected ? badge.remove() : host.append(badge)
);
control("Toggle portrait", () => {
  portrait = !portrait;
  configure();
});
control("Hide or restore badge", () => {
  host.hidden = !host.hidden;
});
control("Stall portrait", () => {
  stalled = true;
  configure();
});

const preview = globalThis.__lanyardPreview;
if (preview) {
  const overlay = document.createElement("div");
  overlay.dataset.preview = "";
  overlay.className = styles.preview;
  for (const theme of ["light", "dark"] as const) {
    const layer = document.createElement("div");
    layer.className = styles[theme];
    for (const pose of ["entrance", "rest"] as const) {
      const picture = document.createElement("picture");
      picture.className = styles[pose];
      const source = document.createElement("source");
      const desktop = preview.desktop[theme][pose];
      const mobile = preview.mobile[theme][pose];
      source.media = "(min-width: 768px)";
      source.srcset = `${desktop.src} 1x, ${desktop.src2x} 2x`;
      const img = document.createElement("img");
      img.loading = "lazy";
      img.fetchPriority = "high";
      img.src = mobile.src;
      img.srcset = `${mobile.src} 1x, ${mobile.src2x} 2x`;
      picture.append(source, img);
      layer.append(picture);
    }
    overlay.append(layer);
  }
  badge.append(overlay);
}
configure();
host.append(badge);
