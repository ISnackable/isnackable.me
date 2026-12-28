import { apiVersion } from "@repo/cms/api-version";
import {
  type ProjectedImage,
  portraitUrl,
  socialImageUrl,
} from "@repo/cms/content/images";
import { POST_QUERY } from "@repo/cms/queries/blog";
import { PROJECT_QUERY } from "@repo/cms/queries/projects";
import { createClient } from "@sanity/client";
import type { ComponentProps } from "astro/types";
import { evaluate, parse } from "groq-js";
import { JSDOM } from "jsdom";
import { expect, test } from "vitest";
import ArticleBody from "../src/components/content/ArticleBody.astro";
import SanityImage from "../src/components/SanityImage.astro";
import { render } from "./render";

async function renderImage(props: ComponentProps<typeof SanityImage>) {
  const html = await render(SanityImage, { ...props });
  const image = new JSDOM(html).window.document.querySelector("img");
  if (!image) {
    throw new Error("Missing image");
  }
  return image;
}

const image: ProjectedImage = {
  asset: {
    _id: "image-example-2000x1000-png",
    url: "https://cdn.sanity.io/images/example/production/example-2000x1000.png",
    metadata: { dimensions: { width: 2000 }, lqip: null },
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

test("the build uses its Sanity client for the portrait while preserving the reader crop", () => {
  const client = createClient({
    apiVersion,
    projectId: "buildproject",
    dataset: "staging",
    useCdn: false,
  });
  const portrait = new URL(portraitUrl(image, client));
  expect(portrait.pathname).toBe(
    "/images/buildproject/staging/example-2000x1000.png"
  );
  expect(portrait.search).toBe(new URL(portraitUrl(image)).search);
});

test("portrait and social artwork preserve editorial crop and focal point", () => {
  expect(new URL(portraitUrl(image)).searchParams.get("rect")).toBe(
    "1000,0,1000,1000"
  );
  const social = new URL(socialImageUrl(image));
  expect(Object.fromEntries(social.searchParams)).toMatchObject({
    rect: "200,28,1800,945",
    w: "1200",
    h: "630",
    fm: "jpg",
    fit: "crop",
  });
});

test.each([
  ["post", POST_QUERY, "image"],
  ["project", PROJECT_QUERY, "coverImage"],
] as const)(
  "the %s query passes crop and hotspot to responsive images",
  async (_type, query, field) => {
    const dataset = [
      image.asset,
      {
        _id: "entry",
        _type,
        language: "en",
        slug: { current: "example" },
        [field]: { ...image, asset: { _ref: image.asset?._id } },
      },
    ];
    const document = await (
      await evaluate(parse(query), {
        dataset,
        params: { locale: "en", slug: "example" },
      })
    ).get();
    const element = await renderImage({ image: document[field] });
    expect(new URL(element.src).searchParams.get("rect")).toBe(
      "200,0,1800,1000"
    );
    expect(element.style.objectPosition).toBe("83.333% 50%");
    expect(element.srcset.endsWith(" 1800w")).toBe(true);
  }
);

test("SVGs bypass raster transforms and fall back to localized social cards", async () => {
  const url =
    "https://cdn.sanity.io/images/example/production/diagram-800x600.svg";
  const diagram = {
    ...image,
    asset: { _id: "image-diagram-800x600-svg", url, metadata: null },
  };
  const element = await renderImage({ image: diagram });
  expect(element.src).toBe(url);
  expect(element.srcset).toBe("");
  expect(element.width).toBe(800);
  expect(socialImageUrl(diagram)).toBe("");
  expect(socialImageUrl(null)).toBe("");
});

test("social artwork extracts a still frame from a GIF", () => {
  const url = new URL(
    socialImageUrl({ ...image, asset: { _id: "image-demo-720x480-gif" } })
  );
  expect(url.searchParams.get("frame")).toBe("1");
  expect(url.searchParams.get("fm")).toBe("jpg");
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
