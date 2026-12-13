import { urlFor } from "../content/images";
import type { SanityImageCrop, SanityImageHotspot } from "../sanity.types";

export interface SanityImageProps {
  draggable?: boolean;
  fetchpriority?: "auto" | "high" | "low";
  fill?: boolean;
  height?: number;
  image: {
    _type?: "image";
    asset?: {
      _id: string;
      url?: string | null;
      metadata?: {
        lqip?: string | null;
        dimensions?: { width: number | null; height: number | null } | null;
      } | null;
    } | null;
    alt?: string | null;
    crop?: SanityImageCrop | null;
    hotspot?: SanityImageHotspot | null;
  } | null;
  loading?: "eager" | "lazy";
  priority?: boolean;
  quality?: number;
  sizes?: string;
  width?: number;
}

export function getImageUrl(
  image: SanityImageProps["image"],
  width?: number,
  height?: number
) {
  if (!image?.asset?.url) {
    return null;
  }
  if (width && height) {
    return urlFor(image).width(width).height(height).fit("crop").url();
  }
  return image.asset.url;
}
