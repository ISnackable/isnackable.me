import "../../src/components/home/lanyard/controller";

import type { BadgeConfiguration } from "../../src/components/home/lanyard/configuration";
import { fixturePortrait } from "./lanyard-data";

const host = document.querySelector<HTMLElement>(".lanyard-host");
const nav = document.querySelector("nav");
const badge = document.querySelector<HTMLElement>("lanyard-badge");

if (!host || !nav || !badge) {
  throw new Error("Lanyard fixture markup missing");
}

const config: BadgeConfiguration = JSON.parse(badge.dataset.config ?? "{}");

const configure = () => {
  badge.dataset.config = JSON.stringify(config);
};

const control = (title: string, click: () => void) => {
  const button = document.createElement("button");

  button.textContent = title;
  button.onclick = click;
  nav.append(button);
};

control("Update badge", () => {
  config.dictionary.badgeProfile.name = "Updated identity";
  config.dictionary.cardBackProfile.title = "Updated back";
  configure();
});
control("Dark theme", () => document.documentElement.classList.replace("light", "dark"));
control("Toggle badge", () => (badge.isConnected ? badge.remove() : host.append(badge)));
control("Toggle portrait", () => {
  config.avatarUrl = config.avatarUrl ? undefined : fixturePortrait;
  configure();
});
control("Hide or restore badge", () => {
  host.hidden = !host.hidden;
});
control("Stall portrait", () => {
  config.avatarUrl = "https://lanyard.test/stalled.png";
  configure();
});
