import type { SanityClient } from "@sanity/client";
import { stegaClean } from "@sanity/client/stega";
import {
  createImageUrlBuilder,
  type InferImageValue,
  type SanityImageSource,
} from "@sanity/image-url";
import { getSanityConfig } from "../config";
import type { PAGE_QUERY_RESULT, POST_QUERY_RESULT } from "../sanity.types";

export type ProjectedImage = InferImageValue<POST_QUERY_RESULT>;
type SocialImage = NonNullable<PAGE_QUERY_RESULT>["seo"]["image"];

const { PUBLIC_SANITY_PROJECT_ID, PUBLIC_SANITY_DATASET } = getSanityConfig();
const builder = createImageUrlBuilder({
  projectId: PUBLIC_SANITY_PROJECT_ID,
  dataset: PUBLIC_SANITY_DATASET,
});

export function urlFor(source: SanityImageSource) {
  return builder.image(stegaClean(source));
}

// The capture script and the rendered badge must compute identical preview keys.
export function portraitUrl(
  image: ProjectedImage | null,
  client?: SanityClient
) {
  if (!image?.asset) {
    return "";
  }
  // During Astro config loading the build client already knows the target dataset.
  const portraits = client ? createImageUrlBuilder(client) : builder;
  if (image.asset._id.endsWith("-svg")) {
    return portraits.image(image.asset._id).url();
  }
  return portraits.image(stegaClean(image)).size(512, 512).fit("crop").url();
}

// Social scrapers need a still raster. Let the localized card handle SVG uploads.
export function socialImageUrl(image: SocialImage | undefined) {
  if (!image?.asset || image.asset._id.endsWith("-svg")) {
    return "";
  }
  const sized = urlFor(image).size(1200, 630).fit("crop").format("jpg");
  return image.asset._id.endsWith("-gif") ? sized.frame(1).url() : sized.url();
}
