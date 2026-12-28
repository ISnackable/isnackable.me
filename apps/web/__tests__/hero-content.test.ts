import {
  getDefaultHomeSections,
  type HeroSectionContent,
} from "@repo/cms/content/pages";
import en from "@repo/internationalization/messages/en.json";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { HeroFolder } from "../src/components/home/folder/hero-folder";
import { getHeroContent } from "../src/components/home/hero-content";

function heroContent(
  displayName: string | null,
  badge: HeroSectionContent["badge"] = null,
  media: Pick<
    Partial<HeroSectionContent>,
    "gallery" | "folderItems" | "folderLabel" | "tracks"
  > = {}
) {
  const hero = getDefaultHomeSections().find(
    (section) => section._type === "heroSection"
  );
  if (!hero) {
    throw new Error("Expected the hero blueprint");
  }
  return getHeroContent(
    { ...hero, displayName, badge, ...media },
    en.web.home,
    ""
  );
}

function renderFolder(content: ReturnType<typeof heroContent>, locale = "en") {
  return renderToStaticMarkup(
    createElement(HeroFolder, {
      label: content.folderLabel,
      items: content.folderItems,
      locale,
      preview: false,
      copy: en.web.home.folder,
    })
  );
}

test.each([null, "", "   "])(
  "a missing hero name (%s) uses the generic label",
  (value) => {
    const content = heroContent(value);
    expect(content.name).toBe(en.web.home.hero.placeholderName);
    expect(content.hasDecorations).toBe(false);
  }
);

test("the hero's authored name is its only personal name source", () => {
  expect(heroContent("Hero identity").name).toBe("Hero identity");
});

const emptyBadge: NonNullable<HeroSectionContent["badge"]> = {
  displayName: null,
  portrait: null,
  status: null,
  pass: null,
  handle: null,
  summary: null,
  details: null,
  backTitle: null,
  backSubtitle: null,
  backDescription: null,
};

test("an empty badge uses its own placeholder and never borrows the hero name", () => {
  const { badge } = heroContent("Central heading", emptyBadge);
  expect(badge?.dictionary.badgeProfile.name).toBe("Badge name");
  expect(badge?.avatarUrl).toBe("");
});

test("the badge's name and portrait come from its own fields", () => {
  const content = heroContent("Central heading", {
    ...emptyBadge,
    displayName: "Badge identity",
    portrait: {
      asset: {
        _id: "image-badge-1024x1024-png",
        url: "https://cdn.sanity.io/images/example/production/badge-1024x1024.png",
        metadata: null,
      },
      alt: "Badge portrait",
      crop: null,
      hotspot: null,
    },
  });
  expect(content.badge?.dictionary.badgeProfile.name).toBe("Badge identity");
  const portrait = new URL(content.badge?.avatarUrl ?? "");
  expect(portrait.hostname).toBe("cdn.sanity.io");
  expect(portrait.pathname).toContain("/badge-1024x1024.png");
  expect(Object.fromEntries(portrait.searchParams)).toEqual({
    w: "512",
    h: "512",
    fit: "crop",
    fm: "webp",
  });
});

test("music artwork negotiates raster formats and preserves SVG originals", () => {
  const { tracks } = heroContent("Name", null, {
    tracks: ["png", "svg"].map((format) => ({
      _key: format,
      title: "Track",
      artist: "Artist",
      url: "https://example.org/audio",
      cover: {
        asset: {
          _id: `image-cover-800x800-${format}`,
          url: null,
          metadata: null,
        },
        alt: null,
        crop: null,
        hotspot: null,
      },
    })),
  });
  expect(new URL(tracks[0].cover).searchParams.get("auto")).toBe("format");
  expect(tracks[0].coverSrcSet).toContain(" 640w");
  expect(tracks[1].cover.endsWith("/cover-800x800.svg")).toBe(true);
  expect(tracks[1].coverSrcSet).toBeUndefined();
});

function photoFixture(name: string) {
  return {
    _key: name,
    asset: {
      _id: `image-${name}`,
      url: `https://example.com/${name}.png`,
      metadata: null,
    },
    alt: `${name} photo`,
    caption: null,
    crop: null,
    hotspot: null,
  };
}

const projectEntry = {
  _key: "chosen-project",
  document: {
    _type: "project" as const,
    language: "en",
    title: "A selected project",
    slug: "selected-project",
    summary: "A project summary without an uploaded image.",
  },
};
const articleEntry = {
  _key: "chosen-article",
  document: {
    _type: "post" as const,
    language: "en",
    title: "A selected article",
    slug: "selected-article",
    summary: "An article description.",
  },
};

test.each([
  {
    name: "collage only",
    collage: true,
    folder: false,
    expectedPhoto: "https://example.com/collage.png",
  },
  {
    name: "folder only",
    collage: false,
    folder: true,
    expectedPhoto: undefined,
  },
  {
    name: "both widgets",
    collage: true,
    folder: true,
    expectedPhoto: "https://example.com/collage.png",
  },
])("$name uses independent content", ({ collage, folder, expectedPhoto }) => {
  const content = heroContent("Main heading", null, {
    gallery: collage ? [photoFixture("collage")] : [],
    folderItems: folder ? [projectEntry, articleEntry] : [],
  });
  expect(Boolean(content.folderItems.length)).toBe(folder);
  expect(Boolean(content.collagePhotos.length)).toBe(collage);
  expect(content.collagePhotos[0]?.asset?.url).toBe(expectedPhoto);
});

test.each([
  { name: "without a collage", gallery: [] },
  { name: "with a collage", gallery: [photoFixture("collage")] },
])("renders both kinds of folder links $name", ({ gallery }) => {
  const content = heroContent("Main heading", null, {
    gallery,
    folderItems: [projectEntry, articleEntry],
  });
  const html = renderFolder(content);
  expect(html).toContain('href="/en/projects/selected-project"');
  expect(html).toContain('href="/en/blog/selected-article"');
  expect(html).toContain(projectEntry.document.summary);
  expect(html).toContain(articleEntry.document.summary);
  expect(html).toContain(en.web.home.folder.project);
  expect(html).toContain(en.web.home.folder.article);
});

test("the folder uses an authored label and links within the current locale", () => {
  const content = heroContent("Name", null, {
    folderLabel: "From my desk",
    folderItems: [projectEntry, articleEntry],
  });
  const html = renderFolder(content, "ja");
  expect(html).toContain('aria-label="From my desk"');
  expect(html).toContain('href="/ja/projects/selected-project"');
  expect(html).toContain('href="/ja/blog/selected-article"');
});

test("the folder stays hidden when no usable content is selected", () => {
  const content = heroContent("Name", null, {
    folderItems: [
      { ...projectEntry, document: { ...projectEntry.document, title: "   " } },
      { ...articleEntry, document: { ...articleEntry.document, slug: "" } },
    ],
  });
  expect(content.folderItems).toEqual([]);
  expect(content.hasDecorations).toBe(false);
});
