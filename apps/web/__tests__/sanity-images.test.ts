import {
  getImageUrl,
  type SanityImageProps,
} from "@repo/cms/components/sanity-image";
import { JSDOM } from "jsdom";
import { expect, test, vi } from "vitest";
import ArticleBody from "../src/components/ArticleBody.astro";
import SanityImage from "../src/components/SanityImage.astro";
import { render } from "./render";

async function renderImage(props: SanityImageProps) {
  const html = await render(SanityImage, { ...props });
  const image = new JSDOM(html).window.document.querySelector("img");
  if (!image) {
    throw new Error("Missing image");
  }
  return image;
}

vi.mock("@repo/cms/keys", () => ({
  keys: () => ({
    PUBLIC_SANITY_PROJECT_ID: "example",
    PUBLIC_SANITY_DATASET: "production",
  }),
}));

const image: NonNullable<SanityImageProps["image"]> = {
  asset: {
    _id: "image-example-2000x1000-png",
    url: "https://cdn.sanity.io/images/example/production/example-2000x1000.png",
  },
  alt: "Image with an off-centre subject",
  crop: { _type: "sanity.imageCrop", left: 0.1, right: 0, top: 0, bottom: 0 },
  hotspot: {
    _type: "sanity.imageHotspot",
    x: 0.85,
    y: 0.5,
    width: 0.1,
    height: 0.2,
  },
};

test("dimensioned collage and filled About images preserve editorial crop and focal point", async () => {
  const about = await renderImage({
    image,
    fill: true,
    width: 1040,
    height: 650,
  });
  const collage = await renderImage({ image, width: 260, height: 200 });
  expect(about).not.toBeNull();
  expect(collage).not.toBeNull();
  const aboutUrl = new URL(String(about.src));
  const collageUrl = new URL(String(collage.src));
  expect(aboutUrl.searchParams.get("w")).toBe("1040");
  expect(aboutUrl.searchParams.get("h")).toBe("650");
  expect(aboutUrl.searchParams.get("rect")).toBe("400,0,1600,1000");
  expect(collageUrl.searchParams.get("rect")).toBe("700,0,1300,1000");
  expect(about.className).toContain("absolute");
  expect(about.width).toBe(1040);
});

test("article blur previews stay inside the contained cover image", async () => {
  const html = await render(ArticleBody, {
    content: [],
    title: "Example",
    image: {
      ...image,
      asset: {
        _id: "image-example-2000x1000-jpg",
        url: "https://cdn.sanity.io/images/example/production/example-2000x1000.jpg",
        metadata: { lqip: "data:image/jpeg;base64,AA==" },
      },
    },
  });
  const cover = new JSDOM(html).window.document.querySelector("img");
  expect(cover?.getAttribute("style")).toContain("background-size:contain");
  expect(cover?.getAttribute("style")).not.toContain("object-position:");
});

test("dimensioned image URLs preserve editorial crop and focal point", () => {
  const url = getImageUrl(image, 512, 384);
  expect(url).not.toBeNull();
  expect(new URL(url ?? "").searchParams.get("rect")).toBe("667,0,1333,1000");
});

test("offers responsive Sanity URLs with quality and format negotiation", async () => {
  const element = await renderImage({
    image,
    quality: 65,
    sizes: "480px",
    priority: true,
    width: 640,
    height: 320,
  });
  expect(element.localName).toBe("img");
  expect(element.getAttribute("loading")).toBe("eager");
  expect(element.getAttribute("fetchpriority")).toBe("high");
  expect(element.getAttribute("sizes")).toBe("480px");
  expect(element.srcset).toContain(" 320w, ");
  expect(element.srcset.endsWith(" 1280w")).toBe(true);
  const url = new URL(element.src);
  expect(url.host).toBe("cdn.sanity.io");
  expect(url.pathname).toContain("/images/example/production/");
  expect(url.searchParams.get("q")).toBe("65");
  expect(url.searchParams.get("auto")).toBe("format");
});
