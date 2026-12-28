import { generatePreviews } from "../../scripts/lanyard/generate.mjs";
import { fixtureDictionary, fixturePortrait } from "./lanyard-data.ts";

await generatePreviews(
  [
    {
      key: "smoke",
      locale: "ja",
      portrait: fixturePortrait,
      dictionary: fixtureDictionary,
    },
  ],
  { smoke: true }
);
