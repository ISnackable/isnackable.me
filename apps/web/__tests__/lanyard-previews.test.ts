import { expect, test } from "vitest";
import { LANYARD_PREVIEW_VERSION } from "../src/components/home/lanyard/preview";
import { lanyardPreviewKey } from "../src/components/home/lanyard/preview-key";
import { findLanyardPreview } from "../src/components/home/lanyard/previews";
import { fixtureDictionary } from "./fixtures/lanyard-data";

const portrait =
  "https://cdn.sanity.io/images/project/dataset/portrait.png?rect=0,0,512,512";
const key = lanyardPreviewKey(fixtureDictionary, portrait);
const images = {
  entrance: { src: "/entrance.webp", src2x: "/entrance-2x.webp" },
  rest: { src: "/rest.webp", src2x: "/rest-2x.webp" },
};
const preview = {
  contentKey: key,
  desktop: { light: images, dark: images },
  mobile: { light: images, dark: images },
};

const manifest = {
  version: LANYARD_PREVIEW_VERSION,
  previews: { [key]: preview },
};

test("uses the matching published preview for both initial and revalidated pages", () => {
  expect(findLanyardPreview(manifest, fixtureDictionary, portrait)).toEqual(
    preview
  );
});

test("never flashes an old name, detail, or portrait after a CMS edit", () => {
  for (const badgeProfile of [
    { ...fixtureDictionary.badgeProfile, name: "New name" },
    { ...fixtureDictionary.badgeProfile, details: ["Updated detail"] },
  ]) {
    expect(
      findLanyardPreview(
        manifest,
        { ...fixtureDictionary, badgeProfile },
        portrait
      )
    ).toBeUndefined();
  }
  expect(
    findLanyardPreview(manifest, fixtureDictionary, `${portrait}&crop=top`)
  ).toBeUndefined();
});

test("back-only edits retain the current front preview", () => {
  expect(
    findLanyardPreview(
      manifest,
      {
        ...fixtureDictionary,
        cardBackProfile: {
          ...fixtureDictionary.cardBackProfile,
          title: "Updated access",
        },
      },
      portrait
    )
  ).toEqual(preview);
});

test("omits missing, incompatible, or mismatched preview artifacts", () => {
  for (const fixture of [
    undefined,
    { ...manifest, version: -1 },
    {
      ...manifest,
      previews: { [key]: { ...preview, contentKey: "outdated" } },
    },
  ]) {
    expect(
      findLanyardPreview(fixture, fixtureDictionary, portrait)
    ).toBeUndefined();
  }
});
